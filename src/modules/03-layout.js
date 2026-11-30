import { S } from './00-store.js';
import { rebuild, save, snap } from './02-modelo.js';
import { render, renderList, select, v } from './04b-render-mapa.js';
import { escAttr } from './04c-ficha-formularios.js';
import { rebuildUI } from './07-ui.js';
import { renderRack } from './08-rack.js';
import { t } from './dom.js';
// ---------- layout ----------
export const ZBOX=[];
export function descZonas(z,acc){
  acc=acc||[];
  Object.keys(S.doc.zparent||{}).forEach(k=>{
    if(S.doc.zparent[k]===z&&acc.indexOf(k)<0&&k!==z){acc.push(k);descZonas(k,acc);}
  });
  return acc;
}
export function allZonas(){const s=[];S.nodes.forEach(n=>{if(s.indexOf(n.zona)<0)s.push(n.zona);});
  (S.doc.zonasExtra||[]).forEach(z=>{if(s.indexOf(z)<0)s.push(z);});
  return s.sort((a,b)=>a.localeCompare(b,'es'));}
export function zonasConEquipos(z){ return S.nodes.filter(function(n){return n.zona===z;}); }
export function zonasHijas(z){ return Object.keys(S.doc.zparent||{}).filter(function(k){return S.doc.zparent[k]===z;}); }
export function renombrarZona(oldN,newN){
  var z=String(newN==null?'':newN).trim();
  if(!z||z===oldN)return false;
  if(allZonas().indexOf(z)>=0){alert('Ya existe una sección llamada "'+z+'".');return false;}
  S.nodes.forEach(function(n){ if(n.zona===oldN)n.zona=z; });
  if(S.doc.nodes)S.doc.nodes.forEach(function(n){ if(n.zona===oldN)n.zona=z; });
  if(S.doc.zonasExtra)S.doc.zonasExtra=S.doc.zonasExtra.map(function(x){return x===oldN?z:x;});
  if(S.doc.zparent){
    var np={};
    Object.keys(S.doc.zparent).forEach(function(k){
      var vv=S.doc.zparent[k];
      np[k===oldN?z:k]=(vv===oldN?z:vv);
    });
    S.doc.zparent=np;
  }
  ZBOX.forEach(function(b){ if(b.z===oldN)b.z=z; });
  if(S.doc.zpos)S.doc.zpos.forEach(function(b){ if(b.z===oldN)b.z=z; });
  save(); rebuild(); render(); renderZmodal();
  if(typeof renderRack==='function')try{renderRack();}catch(e){}
  return true;
}
export function moverEquiposDe(z){
  var otros=allZonas().filter(function(x){return x!==z;});
  if(!otros.length){ alert('No hay otra zona a la que mover los equipos. Crea una primero.'); return; }
  var fila=[].slice.call(document.querySelectorAll('#zmodal .zrow')).filter(function(row){
    var s=row.querySelector('.zn'); return s&&s.dataset.ren===z; })[0];
  if(!fila)return;
  var sel=document.createElement('select');
  sel.className='mvsel';
  sel.innerHTML='<option value="">Mover los equipos a...</option>'+otros.map(function(x){
    return '<option value="'+escAttr(x)+'">'+escAttr(x)+'</option>';}).join('');
  sel.onchange=function(){
    var t=sel.value; if(!t)return;
    snap();
    S.doc.nodes.forEach(function(n){ if(n.zona===z)n.zona=t; });
    S.nodes.forEach(function(n){ if(n.zona===z)n.zona=t; });
    save(); rebuild(); layout(); render(); renderList(); renderZmodal();
  };
  var c=fila.querySelector('.zc'); if(c)c.replaceWith(sel); else fila.appendChild(sel);
}
export function borrarZona(z){
  var dentro=zonasConEquipos(z);
  if(dentro.length){
    var lista=dentro.slice(0,6).map(function(n){return '\u00b7 '+n.nombre;}).join('\n');
    alert('No se puede eliminar la zona "'+z+'".\n\nTiene '+dentro.length+
      ' equipo(s) vinculado(s):\n'+lista+(dentro.length>6?'\n\u2026 y '+(dentro.length-6)+' m\u00e1s':'')+
      '\n\nPulsa el bot\u00f3n ⇄ de esta fila para moverlos a otra zona y despu\u00e9s b\u00f3rrrala.');
    return false;
  }
  var hijos=zonasHijas(z);
  if(hijos.length){
    if(!confirm('Las subzonas '+hijos.join(', ')+' quedar\u00e1n sin zona padre. \u00bfEliminar la zona igualmente?'))return false;
    Object.keys(S.doc.zparent).forEach(function(k){ if(S.doc.zparent[k]===z)delete S.doc.zparent[k]; });
  }

  if(!confirm('\u00bfEliminar la zona "'+z+'"?'))return false;
  snap();
  S.doc.zonasExtra=(S.doc.zonasExtra||[]).filter(function(x){return x!==z;});
  delete S.doc.zparent[z];
  for(var i=ZBOX.length-1;i>=0;i--){ if(ZBOX[i].z===z)ZBOX.splice(i,1); }
  S.doc.zpos=JSON.parse(JSON.stringify(ZBOX));
  save(); rebuild(); rebuildUI(); render(); renderList(); renderZmodal();
  return true;
}
export function renderZmodal(){
  const box=document.getElementById('zlist'); if(!box)return;
  const zs=allZonas();
  box.innerHTML=zs.map(z=>{
    const bad=[z].concat(descZonas(z));
    const opts=['<option value="">— sin padre —</option>'].concat(
      zs.filter(o=>bad.indexOf(o)<0).map(o=>`<option value="${escAttr(o)}"${(S.doc.zparent[z]===o)?' selected':''}>${escAttr(o)}</option>`)
    ).join('');
    const kids=Object.keys(S.doc.zparent).filter(k=>S.doc.zparent[k]===z).length;
    const cnt=S.nodes.filter(n=>n.zona===z).length;
    const vacia=cnt===0;
    return `<div class="zrow"><span class="zn" data-ren="${escAttr(z)}" title="Clic para cambiar el nombre">${escAttr(z)}<i class="pen">✎</i></span>
      <span class="zc">${cnt} equipos${kids?' · '+kids+' sub':''}</span>
      <select data-z="${escAttr(z)}">${opts}</select>
      <span class="zact">${((S.doc.zlock||[]).indexOf(z)>=0
        ? '<button class="x" data-lock="'+escAttr(z)+'" title="Sección fija: no se puede mover. Pulsa para desbloquear" style="color:#4f8cff">\ud83d\udd12</button>'
        : '<button class="x" data-lock="'+escAttr(z)+'" title="Fijar esta sección para que no se mueva">\ud83d\udd13</button>')}${vacia?'':'<button class="x" data-mv="${escAttr(z)}" title="Mover estos equipos a otra zona">⇄</button>'}
      <button class="x" data-del="${escAttr(z)}" title="${vacia?'Eliminar zona':'Tiene '+cnt+' equipos: no se puede eliminar'}"
        style="${vacia?'':'opacity:.45;cursor:not-allowed'}">✕</button></span></div>`;
  }).join('');
  box.querySelectorAll('button[data-lock]').forEach(function(b){
    b.onclick=function(){ var z=b.dataset.lock;
      S.doc.zlock=S.doc.zlock||[];
      var i=S.doc.zlock.indexOf(z);
      if(i>=0)S.doc.zlock.splice(i,1); else S.doc.zlock.push(z);
      save(); renderZmodal(); render();
    };
  });
  box.querySelectorAll('button[data-del]').forEach(function(b){
    b.onclick=function(){ borrarZona(b.dataset.del); };
  });
  box.querySelectorAll('button[data-mv]').forEach(function(b){
    b.onclick=function(ev){ ev.stopPropagation(); moverEquiposDe(b.dataset.mv); };
  });
  box.querySelectorAll('.zn[data-ren]').forEach(function(sp){
    sp.onclick=function(ev){
      ev.stopPropagation();
      if(sp.dataset.ed)return;
      var zz=sp.dataset.ren;
      sp.dataset.ed='1';
      var inp=document.createElement('input');
      inp.className='znedit'; inp.value=zz;
      sp.textContent=''; sp.appendChild(inp);
      inp.focus(); inp.select();
      var fin=function(ok){
        if(!sp.dataset.ed)return;
        delete sp.dataset.ed;
        var nv=String(inp.value||'').trim();
        if(ok&&nv&&nv!==zz){ if(!renombrarZona(zz,nv))renderZmodal(); }
        else renderZmodal();
      };
      inp.onkeydown=function(e){
        if(e.key==='Enter'){e.preventDefault();fin(true);}
        else if(e.key==='Escape'){e.preventDefault();fin(false);}
      };
      inp.onblur=function(){fin(true);};
    };
  });
  box.querySelectorAll('select[data-z]').forEach(sel=>{
    sel.onchange=()=>{
      const z=sel.dataset.z, v=sel.value;
      snap();
      if(v)S.doc.zparent[z]=v; else delete S.doc.zparent[z];
      save(); render(); renderZmodal();
    };
  });
}
export function applyTitle(){
  const t=document.getElementById('ttl'), s=document.getElementById('sub');
  if(t)t.textContent=S.doc.title; if(s)s.textContent=S.doc.sub;
  document.title=S.doc.title;
}
export function layout(){
  ZBOX.length=0;
  const ORD=['Rack Oficinas PB','OFICINAS PB','OFICINAS P1','Oficina Ángel PB',
             'NAVE 1','Sección Corte','NAVE 3','Línea DA FOREL','NAVE 2'];
  const zs=ORD.filter(z=>S.zonas.includes(z)).concat(S.zonas.filter(z=>!ORD.includes(z)));
  const w={switch:0,router:0,firewall:0,server:1,nas:1,nvr:2,wifi:2,pc:3,otro:4};
  const SX=124,SY=100,boxes=[];
  zs.forEach(z=>{
    const m=S.nodes.filter(n=>n.zona===z); if(!m.length)return;
    m.sort((a,b)=>((w[a.tipo]??9)-(w[b.tipo]??9))||a.nombre.localeCompare(b.nombre,'es'));
    const cols=Math.max(1,Math.ceil(Math.sqrt(m.length*1.15)));
    const rows=Math.ceil(m.length/cols);
    boxes.push({z,m,cols,rows,bw:cols*SX+26,bh:rows*SY+54});
  });
  (S.doc.zonasExtra||[]).forEach(z=>{
    if(boxes.some(b=>b.z===z))return;
    boxes.push({z,m:[],cols:0,rows:0,bw:340,bh:150});
  });
  const MAXW=1330, GAP=26; const rows=[]; let row=[],wsum=0;
  boxes.forEach(b=>{ if(wsum>0&&wsum+GAP+b.bw>MAXW){rows.push(row);row=[];wsum=0;}
    row.push(b); wsum+=b.bw+GAP; });
  if(row.length)rows.push(row);
  let y=0;
  rows.forEach(r=>{ const maxh=Math.max(...r.map(b=>b.bh));
    const total=r.reduce((s,b)=>s+b.bw,0)+GAP*(r.length-1);
    let x=Math.max(0,(MAXW-total)/2);
    r.forEach(b=>{ b.x=x; b.y=y+(maxh-b.bh)/2; x+=b.bw+GAP; });
    y+=maxh+GAP; });
  boxes.forEach(b=>{
    b.m.forEach((n,k)=>{
      const c=k%b.cols,r=Math.floor(k/b.cols);
      n.x=b.x+b.bw/2+(c-(b.cols-1)/2)*SX;
      n.y=b.y+42+r*SY;
      n.nx=n.x; n.ny=n.y;
    });
    ZBOX.push({z:b.z,x:b.x,y:b.y,w:b.bw,h:b.bh});
  });
  if(S.doc){S.doc.zpos=JSON.parse(JSON.stringify(ZBOX));S.nodes.forEach(function(n){n.nx=n.x;n.ny=n.y;});}
}

export function restoreLayout(){
  if(!(S.doc.zpos&&S.doc.zpos.length))return false;
  ZBOX.length=0; S.doc.zpos.forEach(b=>ZBOX.push({z:b.z,x:b.x,y:b.y,w:b.w,h:b.h}));
  S.nodes.forEach(n=>{ if(typeof n.nx!=='number'||typeof n.ny!=='number'){
    const b=ZBOX.find(x=>x.z===n.zona); if(b){n.nx=b.x+b.w/2; n.ny=b.y+b.h/2;} } });
  return true;
}

// se asegura de que todas las secciones tienen su caja (para poder moverlas)
export function ensureZoneBoxes(){
  var added=false;
  (S.zonas||[]).forEach(function(z){
    if(!z)return;
    if(ZBOX.some(function(b){return b.z===z;}))return;
    var ns=S.nodes.filter(function(n){return n.zona===z;});
    var b=null;
    if(ns.length){
      var x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
      ns.forEach(function(n){
        var x=(typeof n.x==='number')?n.x:(n.nx||0), y=(typeof n.y==='number')?n.y:(n.ny||0);
        if(x<x0)x0=x; if(x>x1)x1=x; if(y<y0)y0=y; if(y>y1)y1=y;
      });
      b={z:z,x:x0-140,y:Math.max(0,y0-56),w:Math.max(260,(x1-x0)+280),h:Math.max(150,(y1-y0)+170)};
    } else {
      var maxY=0; ZBOX.forEach(function(q){ if(q.y+q.h>maxY)maxY=q.y+q.h; });
      b={z:z,x:40,y:maxY+26,w:340,h:150};
    }
    ZBOX.push(b); added=true;
  });
  if(added){ try{ S.doc.zpos=JSON.parse(JSON.stringify(ZBOX)); }catch(e){} }
  return added;
}
