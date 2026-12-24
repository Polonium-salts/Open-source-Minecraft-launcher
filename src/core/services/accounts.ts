import { Service, type Context } from "@cordisjs/core";
import type { AccountKind, LittleSkinAccount, MsAccount } from "../../lib/types.ts";
import { Snapshot } from "./snapshot.ts";
import "../types.ts";

type Kind = AccountKind | "offline";
interface Accounts {
  accountKind: Kind;
  msAccount: MsAccount | null;
  lsAccount: LittleSkinAccount | null;
}

function initialKind(): Kind {
  try {
    const saved = localStorage.getItem("osml.accountKind");
    if (saved === "microsoft" || saved === "littleskin" || saved === "offline") return saved;
    return localStorage.getItem("osml.offlineMode") === "1" ? "offline" : "microsoft";
  } catch {
    return "microsoft";
  }
}

export class AccountService extends Service {
  static inject = ["settings", "backend", "notify"];
  readonly state = new Snapshot<Accounts>({
    accountKind: initialKind(), msAccount: null, lsAccount: null,
  });

  // A late refresh must never overwrite a later sign-in or undo a sign-out.
  private revision = { microsoft: 0, littleskin: 0 };

  constructor(ctx: Context) { super(ctx, "accounts", true); }

  get bedrockSignedIn() {
    const { accountKind, msAccount } = this.state.read();
    return accountKind === "microsoft" && Boolean(msAccount?.signedIn);
  }

  private commit(patch: Partial<Accounts>) {
    const next = { ...this.state.read(), ...patch };
    this.state.publish(next);
    this.ctx.backend.api.setBedrockAccountMode(this.bedrockSignedIn);
    if (patch.accountKind) {
      try {
        localStorage.setItem("osml.accountKind", next.accountKind);
        localStorage.setItem("osml.offlineMode", next.accountKind === "offline" ? "1" : "0");
      } catch { /* Storage is optional in preview mode. */ }
    }
  }

  select = (accountKind: Kind) => this.commit({ accountKind });

  signOut = (kind: AccountKind) => {
    this.revision[kind]++;
    const current = this.state.read();
    this.commit({
      accountKind: current.accountKind === kind ? "offline" : current.accountKind,
      ...(kind === "microsoft" ? { msAccount: null } : { lsAccount: null }),
    });
  };

  signedInMs = (msAccount: MsAccount) => {
    this.commit({ msAccount, accountKind: "microsoft" });
    return this.refresh("microsoft", true);
  };

  signedInLs = (lsAccount: LittleSkinAccount) => {
    this.commit({ lsAccount, accountKind: "littleskin" });
    return this.refresh("littleskin", true);
  };

  async refresh(kind: AccountKind, keepOnEmpty = false) {
    const ticket = ++this.revision[kind];
    const api = this.ctx.backend.api;
    try {
      let account;
      if (kind === "microsoft") {
        const msAccount = await api.getMsAccount(this.ctx.settings.current.msClientId || undefined);
        if (this.revision[kind] !== ticket || (!msAccount && keepOnEmpty)) return;
        this.commit({ msAccount });
        account = msAccount;
      } else {
        const lsAccount = await api.getLittleSkinAccount();
        if (this.revision[kind] !== ticket || (!lsAccount && keepOnEmpty)) return;
        this.commit({ lsAccount });
        account = lsAccount;
      }
      if (account?.sessionError) {
        this.ctx.notify.send("info", account.name + " 的登录状态需要刷新", account.sessionError);
      }
    } catch (error) {
      if (ticket === this.revision[kind]) console.warn("账户刷新失败", kind, error);
    }
  }

  protected override start() {
    if (typeof window !== "undefined") {
      this.select(this.state.read().accountKind);
      void this.refresh("microsoft");
      void this.refresh("littleskin");
    }
    this.ctx.on("settings/change", (next, prev) => {
      if (next.msClientId !== prev.msClientId) void this.refresh("microsoft");
    });
  }

  protected override stop() {
    this.revision.microsoft++;
    this.revision.littleskin++;
  }
}
