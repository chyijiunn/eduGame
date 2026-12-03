'use strict';
function resizeMini(){let el=$('miniWrap');el.style.removeProperty('--actualMapSide');let base=Math.round(el.getBoundingClientRect().width/(mapExpanded?2:1))||100;el.style.setProperty('--actualMapSide',base+'px');let w=base*(mapExpanded?2:1),d=Math.min(devicePixelRatio||1,2);mapCssW=w;mapPixelRatio=d;mini.width=mini.height=Math.round(w*d);mapScale=(w/(mapExpanded?2:1))/200*(scene.kind==='test'?.78:.55)}
$('mini').onclick=()=>{mapExpanded=!mapExpanded;$('miniWrap').classList.toggle('expanded',mapExpanded);$('mini').setAttribute('aria-expanded',String(mapExpanded));$('mini').setAttribute('aria-label',mapExpanded?'縮回小地圖':'擴大小地圖，比例尺不變');resizeMini();$('view').focus({preventScroll:true})};
$('inspectMap').onchange=e=>{inspect=e.target.checked};
