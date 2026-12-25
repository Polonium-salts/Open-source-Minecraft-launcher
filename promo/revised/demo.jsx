import {createRoot} from 'react-dom/client'
import {CordisProvider} from '../../src/core/react'
import {RoomResourcesPanel} from '../../src/components/MultiplayerRoomResources'
const items=(...names)=>names.map(name=>({name,fileId:name,fileName:name,enabled:true}))
const el=document.querySelector('main')
el.style.padding="40px"
createRoot(el).render(<CordisProvider ctx={{on:()=>()=>{}}}><RoomResourcesPanel resources={{versionId:'Fabric 1.21.1',mods:items('Iris Shaders','Sodium'),shaders:items('Complementary'),resourcePacks:[],datapacks:items('Vanilla Tweaks'),versionFiles:items('1.21.1.jar','1.21.1.json','Fabric.json')}} installedVersions={[]} versionIsolation="all" running isGuest hostAddress="localhost" resourcePort={1} resourceToken="demo" gameRoot="game-data"/></CordisProvider>)

