'use strict';
// Bounded, sequential requests; abortable waits. No bypass of provider restrictions.
const PMQueue=(()=>{
 function wait(ms,signal){return new Promise((ok,no)=>{if(signal?.aborted)return no(Error('已取消'));let t=setTimeout(()=>{signal?.removeEventListener('abort',abort);ok()},ms);function abort(){clearTimeout(t);no(Error('已取消'))}signal?.addEventListener('abort',abort,{once:true})})}
 function retryAfter(value,now=Date.now()){if(value==null||value==='')return 0;let n=Number(value);return Number.isFinite(n)?Math.max(0,n*1000):Math.max(0,(Date.parse(value)||0)-now)}
 function retryable(e){return e.status===429||e.status===408||e.status>=500&&e.status<=599||e.name==='TypeError'||e.name==='TimeoutError'||e.name==='AbortError'}
 async function retry(fn,signal,onWait=()=>{},sleep=wait){for(let a=0;;a++){if(signal?.aborted)throw Error('已取消');try{return await fn()}catch(e){if(signal?.aborted||!retryable(e)||a>=3||e.retryAfter>60000)throw e;let delay=Math.max(e.status===429?10000:2000,2000*2**a,e.retryAfter||0);onWait(delay,e,a+1);await sleep(delay,signal)}}}
 return {wait,retryAfter,retryable,retry};
})();
