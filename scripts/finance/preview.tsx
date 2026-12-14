import React from 'react'
import {createRoot} from 'react-dom/client'
import Finance from '../../src/sales/Finance'
createRoot(document.getElementById('root')!).render(<Finance live route={new URLSearchParams(location.search).get('view')||'dashboard_executive'}/>)
