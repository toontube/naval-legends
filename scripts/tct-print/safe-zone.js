<script>/* Safe-zone check copied from CARD-GAME/set-01/tools/render.py: live area = trim minus 3 mm = canvas x 72..744, y 72..1039 */
document.fonts.ready.then(()=>{/* safe-zone check: live area = trim minus 3 mm = canvas x 72..744, y 72..1039 */
const bad=[];document.querySelectorAll('.card *').forEach(e=>{if(e.closest('.photo')&&!e.classList.contains('big'))return;if(e.matches('.bp,.bp img,.plate,.grain,.strip,.ring,.tick,.field,.photo,.bar,.bar .t,.bar .hp,.weap,.w,.mid,.banner,.flag,.stats,.s'))return;
 if(!(e.children.length===0||e.tagName==='IMG'))return;const t=(e.textContent||'').trim();if(e.tagName!=='IMG'&&!t)return;
 const r=e.getBoundingClientRect();if(r.width===0)return;
 const rg=document.createRange();rg.selectNodeContents(e);const q=e.tagName==='IMG'?r:rg.getBoundingClientRect();
 if(q.left<71.5||q.top<71.5||q.right>744.5||q.bottom>1039.5)bad.push((e.className||e.tagName)+':'+t.slice(0,20)+':'+[q.left,q.top,q.right,q.bottom].map(Math.round));});
document.body.dataset.safe=JSON.stringify(bad);});</script>