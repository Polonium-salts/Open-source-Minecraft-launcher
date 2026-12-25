import {createRoot} from 'react-dom/client'
import {PersonalizationCard} from '../../src/components/PersonalizationCard'
const el=document.querySelector("main")
el.style.padding="60px"
createRoot(el).render(<PersonalizationCard versionId="1.21.8" settings={{}} onChange={()=>{}}/>)

