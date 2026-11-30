import { S } from './00-store.js';
import { state } from './01-base.js';
import { save } from './02-modelo.js';
import { render, renderList } from './04b-render-mapa.js';
import { escAttr, showDetail } from './04c-ficha-formularios.js';
import { rebuildUI } from './07-ui.js';

// ---------- capas del mapa ----------
function cntOf(){
  var c={}; S.nodes.forEach(function(n){ if(n.layer)c[n.layer]=(c[n.layer]||0)+1; }); return c;
}

export function renderLayers(){
  var box=document.getElementById('llist'); if(!box)return;
  var L=S.doc.layers||[];
  var cnt=cntOf();
  if(!L.length){
    box.innerHTML='<div class="empty" style="padding:12px 0">Sin capas todavía.<br>Crea una arriba y luego asigna equipos desde la ficha de cada equipo.</div>';
    return;
  }
  box.innerHTML=L.map(function(x){
    return '<div class="lrow2">'+
      '<input type="color" class="lcol" data-id="'+escAttr(x.id)+'" value="'+escAttr(x.col||'#6ea8ff')+'" title="Color de la capa">'+
      '<input class="lnm" data-id="'+escAttr(x.id)+'" value="'+escAttr(x.n||'')+'" placeholder="Nombre de la capa">'+
      '<span class="lcnt" title="Equipos en esta capa">'+(cnt[x.id]||0)+'</span>'+
      '<button class="btn mini ley'+(x.off?' off':'')+'" data-id="'+escAttr(x.id)+'" title="'+(x.off?'Mostrar':'Ocultar')+' esta capa">👁</button>'+
      '<button class="x ldel" data-id="'+escAttr(x.id)+'" title="Eliminar la capa">✕</button>'+
    '</div>';
  }).join('');
  box.querySelectorAll('.lcol').forEach(function(inp){
    inp.oninput=function(ev){ setL(ev.target.dataset.id,{col:ev.target.value}); render(); };
  });
  box.querySelectorAll('.lnm').forEach(function(inp){
    inp.onchange=function(ev){ setL(ev.target.dataset.id,{n:String(ev.target.value||'').trim()||'Capa'}); rebuildUI(); showDetail(); };
  });
  box.querySelectorAll('.ley').forEach(function(b){
    b.onclick=function(ev){ var id=ev.target.dataset.id; var x=findL(id); if(!x)return;
      setL(id,{off:!x.off}); renderLayers(); };
  });
  box.querySelectorAll('.ldel').forEach(function(b){
    b.onclick=function(ev){
      var id=ev.target.dataset.id; var x=findL(id); if(!x)return;
      if(!confirm('¿Eliminar la capa "'+(x.n||'Capa')+'"?\nLos equipos no se borran: solo dejan de tener capa.'))return;
      S.doc.layers=S.doc.layers.filter(function(q){return q.id!==id;});
      S.nodes.forEach(function(n){ if(n.layer===id)delete n.layer; });
      save(); render(); renderList(); renderLayers(); showDetail();
    };
  });
}
function findL(id){ return (S.doc.layers||[]).filter(function(x){return x.id===id;})[0]||null; }
function setL(id,obj){
  var x=findL(id); if(!x)return;
  Object.assign(x,obj); save(); render();
}

export function layerAdd(name){
  var nm=String(name||'').trim(); if(!nm)return false;
  var id='ly'+Date.now().toString(36)+Math.floor(Math.random()*90+10);
  S.doc.layers=S.doc.layers||[];
  S.doc.layers.push({id:id,n:nm,col:'#6ea8ff',off:false});
  save(); render(); renderLayers(); return true;
}

export function bindLayers(){
  var b=document.getElementById('bCapas');
  if(b)b.onclick=function(){ renderLayers(); var m=document.getElementById('lmodal'); if(m)m.classList.add('on'); };
  var c=document.getElementById('l_close');
  if(c)c.onclick=function(){ document.getElementById('lmodal').classList.remove('on'); };
  var add=document.getElementById('ladd');
  if(add)add.onclick=function(){
    var i=document.getElementById('lnueva');
    if(layerAdd(i?i.value:'')){ if(i)i.value=''; }
  };
  var ni=document.getElementById('lnueva');
  if(ni)ni.onkeydown=function(ev){ if(ev.key==='Enter'){ ev.preventDefault(); var a=document.getElementById('ladd'); if(a)a.click(); } };
  var all=document.getElementById('lall');
  if(all)all.onclick=function(){
    (S.doc.layers||[]).forEach(function(x){x.off=false;});
    save(); render(); renderLayers();
  };
  var none=document.getElementById('lnone');
  if(none)none.onclick=function(){
    (S.doc.layers||[]).forEach(function(x){x.off=true;});
    save(); render(); renderLayers();
  };
}
