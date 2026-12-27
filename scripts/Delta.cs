using System;
using System.IO;
using System.IO.Compression;
using System.Text;
using System.Reflection;
using System.Windows.Forms;
using System.Security.Cryptography;

class Delta {
    static string Text(BinaryReader r) {
        return Encoding.UTF8.GetString(r.ReadBytes(r.ReadInt32()));
    }

    static void Restore(BinaryReader r, string source, string dest) {
        string name = Text(r), expected = Text(r);
        if (Path.IsPathRooted(name) || name.Contains("..")) throw new InvalidDataException();
        string file = Path.Combine(dest, name);
        Directory.CreateDirectory(Path.GetDirectoryName(file));
        int size = r.ReadInt32();
        using (var output = File.Open(file, FileMode.CreateNew, FileAccess.ReadWrite)) {
            string previous = Path.Combine(source, name);
            using (var input = File.Exists(previous) ? File.OpenRead(previous) : null) {
                byte[] buf = new byte[65536];
                for (int pos=0; pos<size; pos+=buf.Length) {
                    int n = Math.Min(size-pos,buf.Length);
                    int length = r.ReadInt32();
                    if (length == 0) {
                        if (input == null) throw new FileNotFoundException("缺少旧版文件 " + name);
                        input.Position = pos;
                        if(input.Read(buf,0,n)!=n) throw new InvalidDataException(name);
                        output.Write(buf,0,n);
                    } else {
                        if(length!=n) throw new InvalidDataException(name);
                        output.Write(r.ReadBytes(n),0,n);
                    }
                }
            }
            output.Position = 0;
            using(var sha = SHA256.Create()) {
                string actual=BitConverter.ToString(sha.ComputeHash(output)).Replace("-","");
                if (!actual.Equals(expected,StringComparison.OrdinalIgnoreCase))
                    throw new InvalidDataException("文件校验未通过 " + name);
            }
        }
    }

    [STAThread]
    static int Main(string[] args) {
        string staging = null;
        try {
            using(var resource = Assembly.GetExecutingAssembly().GetManifestResourceStream("patch"))
            using(var r = new BinaryReader(new DeflateStream(resource,CompressionMode.Decompress))) {
                string version = Text(r);
                string source, dest;
                if(args.Length==2) {source=args[0];dest=Path.GetFullPath(args[1]);}
                else {
                    using(var dialog = new OpenFileDialog()) {
                        dialog.Title = "选择已安装的旧版启动器主程序（不是安装包或单文件便携版）";
                        dialog.Filter = "OSML|Open-source-Minecraft-launcher.exe";
                        if(dialog.ShowDialog()!=DialogResult.OK) return 0;
                        source=Path.GetDirectoryName(dialog.FileName);
                    }
                    using(var dialog = new FolderBrowserDialog()) {
                        dialog.Description="选择输出位置，将新建 OSML-"+version+" 文件夹，原版不变";
                        if(dialog.ShowDialog()!=DialogResult.OK) return 0;
                        dest=Path.Combine(dialog.SelectedPath,"OSML-"+version);
                    }
                }
                if(Directory.Exists(dest)||File.Exists(dest)) throw new IOException("输出路径已存在，请选择其他目录。");
                staging=dest+".tmp-"+Guid.NewGuid().ToString("N");
                Directory.CreateDirectory(staging);
                int count=r.ReadInt32();
                for(int i=0;i<count;i++) Restore(r,source,staging);
                Directory.Move(staging,dest);
                staging=null;
                if(args.Length==0) MessageBox.Show("已校验并生成完整启动器，请从新目录运行。\n"+dest,"OSML");
                return 0;
            }
        } catch(Exception ex) {
            if(staging!=null && Directory.Exists(staging)) Directory.Delete(staging,true);
            if(args.Length==0) MessageBox.Show(ex.Message+"\n请核对旧版目录，或改用完整包。","OSML");
            return 1;
        }
    }
}
