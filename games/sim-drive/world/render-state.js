'use strict';
// Lightweight 3-D perspective renderer; no external library, separate from physics.
const canvas=$('view'), ctx=canvas.getContext('2d'), mini=$('mapCanvas'), mc=mini.getContext('2d');let W=1,H=1,camPos=null,camBasis=null,faces=[];let quality=1,mapExpanded=false,inspect=false,mapCssW=1,mapPixelRatio=1,mapScale=1; 
