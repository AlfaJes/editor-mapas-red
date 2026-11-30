import { S } from './00-store.js';
import { TYPE, state } from './01-base.js';
import { capFor, hostOf, save } from './02-modelo.js';
import { cabColor, col } from './04a-geometria.js';
import { render, renderList, select, v } from './04b-render-mapa.js';
import { escAttr } from './04c-ficha-formularios.js';
import { exportRackPNG, renderRack } from './08-rack.js';
import { ppApplyLinks, ppDropNode, ppMakeNode, ppMigrate, ppTotalOf } from './08c-conexiones.js';
import { RACK, svg, t } from './dom.js';
// ---------- armarios reales (rack con U configurables) ----------
// Modelo: S.doc.racks = [{id, n, u, items:[{k:'dev'|'pp', id?, n?, u0, u, ports?, links?}]}]
// u0 = U más baja que ocupa el elemento (1..u). Se dibuja de arriba abajo.


export var ACCESORIOS=[
  {k:'bandeja',  n:'Bandeja',                u:1, col:'#64748b'},
  {k:'bandeja2', n:'Bandeja 2U',             u:2, col:'#64748b'},
  {k:'escobilla',n:'Escobilla',              u:1, col:'#475569'},
  {k:'organizador',n:'Organizador de cables',u:1, col:'#475569'},
  {k:'regleta',  n:'Regleta (PDU)',          u:1, col:'#94a3b8'},
  {k:'ventilador',n:'Ventilador',            u:2, col:'#38bdf8'},
  {k:'ciego',    n:'Ciego',                  u:1, col:'#334155'}
];
export function accById(k){ return ACCESORIOS.filter(function(a){return a.k===k;})[0]||ACCESORIOS[0]; }

export function rackUOf(n){
  var fijo=parseInt(n&&n.u);
  if(fijo>0)return Math.max(1,Math.min(8,fijo));
  var t=n&&n.tipo;
  if(t==='servidor'||t==='nas')return 2;
  if(t==='ups')return 3;
  return 1;
}

export function armariosInit(){
  if(!Array.isArray(S.doc.racks)){
    S.doc.racks=armariosDesdeZonas();
    save();
  }
  S.doc.racks.forEach(function(r){
    if(!Array.isArray(r.items))r.items=[];
    r.u=Math.max(6,Math.min(48,parseInt(r.u)||42));
    r.items.forEach(function(it){ if(!it.k)it.k='dev'; });
  });
}

export function armariosDesdeZonas(){
  var out=[], porZ={};
  S.nodes.forEach(function(n){ var z=n.zona||'Sin zona'; (porZ[z]=porZ[z]||[]).push(n); });
  var i=0;
  Object.keys(porZ).sort(function(a,b){return a.localeCompare(b,'es');}).forEach(function(z){
    var devs=porZ[z].slice().sort(function(a,b){
      var oa=({patch:0,switch:1,router:2,firewall:3,ups:4,servidor:5,nas:6,nvr:7,wifi:8,pc:9})[a.tipo];
      var ob=({patch:0,switch:1,router:2,firewall:3,ups:4,servidor:5,nas:6,nvr:7,wifi:8,pc:9})[b.tipo];
      return ((oa===undefined?9:oa)-(ob===undefined?9:ob))||a.nombre.localeCompare(b.nombre,'es');
    });
    var r={id:'rk'+(++i), n:z.slice(0,28), u:42, items:[]};
    var libre=42;
    devs.forEach(function(n){
      var h=rackUOf(n);
      if(libre-h<1)return;
      r.items.push({k:'dev',id:n.id,u0:libre-h+1,u:h});
      libre-=h;
    });
    out.push(r);
  });
  return out;
}

export function currentRack(){
  if(!Array.isArray(S.doc.racks)||!S.doc.racks.length)return null;
  var id=state.rackId;
  var r=S.doc.racks.filter(function(x){return x.id===id;})[0];
  if(!r){ r=S.doc.racks[0]; state.rackId=r.id; }
  return r;
}


// inserta "extra" U en el armario a partir de la altura del elemento idx:
// lo que esté por encima sube, y el armario crece lo mismo
export function insertarU(r, idx, extra){
  if(!(extra>0)) return;
  var it=r.items[idx]; if(!it) return;
  var base=(it.u0||1);
  var tope=base+Math.max(1,parseInt(it.u)||1)-1;
  r.items.forEach(function(x,i){
    if(i===idx) return;
    var u0=x.u0||1;
    if(u0>tope) x.u0=u0+extra;
  });
  r.u=Math.min(48, (parseInt(r.u)||42)+extra);
}
export function rackOcupados(r,skip){
  var m={};
  r.items.forEach(function(it){
    if(it===skip)return;
    var h=Math.max(1,parseInt(it.u)||1);
    for(var k=0;k<h;k++) m[(it.u0||1)+k]=it;
  });
  return m;
}

// y de la fila superior del elemento
export function yDeU(u0,h,uTotal,U){
  var fila=uTotal-(u0+h-1);        // 0 = arriba del todo
  return {y:26+fila*U};
}

export // texto del tooltip de un puerto del patch (trasera = equipo, delantera = switch)
function _ptit(it,p,ee,pnid,oth){
  var lk=(it&&it.links)?it.links[p]:null;
  var nm=function(x){return x?((S.byId[x.devId]||{}).nombre||'?')+' P'+x.port:null;};
  if(lk&&(lk.a||lk.b)) return 'Puerto '+p+' \u00b7 trasera: '+(nm(lk.a)||'libre')+' \u00b7 delantera: '+(nm(lk.b)||'libre');
  if(ee&&oth) return 'Puerto '+p+' \u2192 '+(oth.nombre||'?')+' P'+(ee.s===pnid?ee.pB:ee.pA);
  return 'Puerto '+p+' (libre)';
}
function portStrip(px1,px2,y,h,id){
  var cap=Math.min(24, capFor(id));
  var band=px2-px1;
  var step=Math.min(16, band/cap);
  var totalW=step*cap;
  var px0=px1+(band-totalW)/2;
  var sh=Math.min(16, Math.max(6, h-8));
  var stripH=7;
  var ty=y+Math.max(0,(h-sh-stripH)/2);
  var s='';
  for(var q=1;q<=cap;q++){
    var e=S.doc.edges.filter(function(x){return (x.s===id&&x.pA===q)||(x.t===id&&x.pB===q);})[0];
    var lc=e?(cabColor(e)||'#4f8cff'):'';
    var _oth=e?(S.byId[e.s===id?e.t:e.s]||{nombre:'?'}):null;
    var _tit='P'+q+(e?(' \u2192 '+(_oth.nombre||'?')+' P'+(e.s===id?e.pB:e.pA)):' (libre)');
    var bx=px0+(q-1)*step;
    var w=Math.max(3,step-1.8);
    s+='<rect class="devport'+(e?' on':'')+'" data-dp="'+id+'" data-p="'+q+'" x="'+(bx+0.9).toFixed(1)+'" y="'+(ty).toFixed(1)+'" width="'+w.toFixed(1)+'" height="'+sh.toFixed(1)+'" rx="1.2"'+(e?' style="fill:'+lc+'"':'')+'><title>'+escAttr(_tit)+'</title></rect>';
  }
  s+='<rect x="'+(px0-2)+'" y="'+(ty+sh).toFixed(1)+'" width="'+(totalW+4)+'" height="'+stripH+'" rx="1" fill="#c9d4e2" opacity=".9" pointer-events="none"/>';
  for(var q2=1;q2<=cap;q2++){
    var bx2=px0+(q2-1)*step;
    s+='<text x="'+(bx2+step/2).toFixed(1)+'" y="'+(ty+sh+5.2).toFixed(1)+'" class="cabpn2" text-anchor="middle" pointer-events="none">'+q2+'</text>';
  }
  return s;
}


// tira de bahias de disco dentro del equipo del armario
const DKCOL={HDD:'#3f7fd6',SSD:'#35c07a',NVMe:'#8b5cf6',SAS:'#e0a13a',eMMC:'#6b8fb8'};
function diskStrip(x0,x1,y,hh,n){
  var dk=(n.disks||[]).filter(Boolean);
  var bays=Math.max(parseInt(n.bays,10)||0,dk.length);
  if(!bays)return '';
  bays=Math.min(bays,10);
  var s='<g class="dkstrip">';
  for(var i=0;i<bays;i++){
    var d=dk[i]||null;
    var x=(x0+i*7).toFixed(1);
    var col=d?(d.st==='fallo'?'#ff5a6a':(d.st==='repuesto'?'#ffd166':(DKCOL[d.t]||'#4f8cff'))):null;
    var tip='Bahía '+(i+1)+(d?(' · '+d.t+' '+d.cap+(d.m?' · '+d.m:'')+' · '+d.st):' · libre');
    s+='<rect x="'+x+'" y="'+y.toFixed(1)+'" width="5" height="'+hh.toFixed(1)+'" rx="1.5" fill="'+(col||'#0b1626')+'" stroke="'+(col||'#26374f')+'"'+(d&&d.st==='repuesto'?' stroke-dasharray="2 1.5"':'')+'>'+
       '<title>'+escAttr(tip)+'</title></rect>';
  }
  s+='</g>';
  return s;
}

export function renderArmarios(){
  if(typeof ppMigrate==='function'){ try{ ppMigrate(); }catch(e){} }
  var wrap=document.getElementById('rack');
  if(!wrap)return;
  armariosInit();
  var r=currentRack();
  if(!r){
    wrap.innerHTML='<div class="rkbar" style="display:flex;gap:6px;align-items:center;padding:8px">'
      +'<button class="btn sm" id="rknew" title="Crear un armario">＋ Armario</button>'
      +'<span style="color:#7d93b3;font-size:11px">Aún no hay armarios</span></div>';
    var nw0=document.getElementById('rknew');
    if(nw0)nw0.onclick=function(){
      var id='rk'+Date.now().toString(36);
      S.doc.racks.push({id:id,n:'Armario 1',u:42,items:[]});
      state.rackId=id; save(); renderArmarios();
    };
    return;
  }

  var opts=S.doc.racks.map(function(x){
    return '<option value="'+x.id+'"'+(x.id===r.id?' selected':'')+'>'+escAttr(x.n)+' ('+x.u+'U)</option>';
  }).join('');
  var _us={}; r.items.forEach(function(it){ if(it.k==='dev'&&it.id)_us[it.id]=1; (it.kids||[]).forEach(function(k){ if(k.id)_us[k.id]=1; }); });
  var libres=S.nodes.filter(function(n){ return !_us[n.id]; });
  var selDev='<select id="armadd" class="rkz"><option value="">+ Equipo…</option>'+
    libres.slice().sort(function(a,b){return a.nombre.localeCompare(b.nombre,'es');})
      .map(function(n){return '<option value="'+n.id+'">'+escAttr(n.nombre)+'</option>';}).join('')+'</select>';

  var head='<div class="rkbar">'+
    '<span class="rkttl">🗄 Armarios</span>'+
    '<div class="rkseg"><button class="btn sm" data-rm="lista">☰ Lista</button><button class="btn sm on" data-rm="armario">🖼 Armario</button></div>'+
    '<select id="rksel" class="rkz">'+opts+'</select>'+
    '<input id="rkname" value="'+escAttr(r.n)+'" title="Nombre del armario" style="width:150px">'+
    '<label class="rklbl">U <input id="rku" type="number" min="6" max="48" value="'+r.u+'" style="width:56px"></label>'+
    selDev+
    '<button class="btn sm" id="rkpp" title="Añadir patch panel de 24 puertos">＋ Patch</button>'+
    '<select id="armacc" class="rkz" title="Añadir accesorio de armario"><option value="">＋ Accesorio…</option>'+
      ACCESORIOS.map(function(a){return '<option value="'+a.k+'">'+a.n+'</option>';}).join('')+'</select>'+
    '<button class="btn sm" id="rknew" title="Crear otro armario">＋ Armario</button>'+
    '<button class="btn sm" id="rkdel" title="Borrar este armario">✕</button>'+
    '<button class="btn sm" id="rkpng2" title="Descargar en PNG">⤓ PNG</button>'+
    '</div>';

  var U=42, uTot=r.u, H=26+uTot*U+18, X0=64, W=680, Wtot=860;
  var s='<div class="cabwrap"><svg class="cabsvg armcab" data-rid="'+r.id+'" viewBox="0 0 '+Wtot+' '+H+'" width="100%" xmlns="http://www.w3.org/2000/svg">';
  s+='<rect x="8" y="8" width="'+(Wtot-16)+'" height="'+(H-16)+'" rx="10" fill="#0d1626" stroke="#243350"/>';
  for(var i=0;i<uTot;i++){
    var yy=26+i*U;
    s+='<text x="30" y="'+(yy+14)+'" class="cabu">U'+(uTot-i)+'</text>';
    s+='<line x1="44" y1="'+(yy+U)+'" x2="'+(Wtot-20)+'" y2="'+(yy+U)+'" stroke="#16233a"/>';
    s+='<rect class="armslot" data-u="'+(uTot-i)+'" x="'+X0+'" y="'+yy+'" width="'+W+'" height="'+U+'" fill="transparent"/>';
  }

  var occ=rackOcupados(r,null);
  r.items.forEach(function(it,idx){
    var h=Math.max(1,parseInt(it.u)||1);
    var pos=yDeU(it.u0||1,h,uTot,U);
    var y=pos.y, hh=h*U-2;
    if(it.k==='acc'){
      var ac=accById(it.acc);
      s+='<g class="armitem acc" data-idx="'+idx+'" data-y="'+y+'">';
      s+='<rect x="'+X0+'" y="'+y+'" width="'+W+'" height="'+hh+'" rx="3" fill="#0f1b2e" stroke="#2a3b57"/>';
      s+='<rect x="'+X0+'" y="'+y+'" width="5" height="'+hh+'" rx="2" fill="'+(ac.col||'#64748b')+'"/>';
      var nk0=(it.kids||[]).length;
      var hdr='';
      if(hh>=44){
        hdr+='<text x="'+(X0+10)+'" y="'+(y+11)+'" class="cabn" style="font-size:11px">'+escAttr(it.n||ac.n)+'</text>';
      }
      // controles en el margen derecho, fuera de la bandeja
      var cx0=X0+W+10;
      hdr+='<text class="armu" data-hu="'+idx+'" x="'+cx0+'" y="'+(y+10)+'" title="Altura fija ('+(it.u||1)+'U). Clic para cambiarla.">'+(it.u||1)+'U</text>';
      hdr+='<text class="cabxx" data-del="'+idx+'" x="'+(cx0+34)+'" y="'+(y+10)+'" title="Quitar la bandeja">✕</text>';
      if(it.acc==='bandeja'||it.acc==='bandeja2'){
        var _usada=0; (it.kids||[]).forEach(function(k){ _usada+=Math.max(1,parseInt(k.h)||1); });
        var _libre=Math.max(0,(it.u||1)-_usada);
        var plus='';
        plus+='<rect class="armplusbox" data-tray="'+idx+'" x="'+(X0+W+8)+'" y="'+(y+hh-15)+'" width="80" height="13" rx="3" fill="#12301f" stroke="#3f7a58" opacity=".95"/>';
        plus+='<text class="armplus" data-tray="'+idx+'" x="'+(X0+W+48)+'" y="'+(y+hh-5)+'" text-anchor="middle" style="font-size:9px" title="Anadir un equipo a esta bandeja">＋ equipo ('+(it.kids||[]).length+')</text>';
        var kids=it.kids||[];
        // reparto en rejilla: si no caben en una columna, se ponen en varias
        var innerTop=y+((hh>=44)?16:3), innerBot=y+hh-5;
        var avail=Math.max(8,innerBot-innerTop);
        var maxRows=Math.max(1,Math.floor(avail/9));
        var cols=Math.max(1,Math.ceil(kids.length/maxRows));
        var rows=Math.max(1,Math.ceil(kids.length/cols));
        var cw=(W-24)/cols, rh=avail/rows;
        kids.forEach(function(k,ki){
          var nd=S.byId[k.id]; if(!nd)return;
          var cc=ki%cols, rr=Math.floor(ki/cols);
          var kh=Math.max(6,Math.min(rh-1.6,44));
          var kfs=Math.max(6,Math.min(10.5,kh-2.6));
          var kx=X0+12+cc*cw, ky=innerBot-(rr+1)*rh+(rh-kh)/2;
          s+='<g class="armkid" data-kid="'+idx+':'+ki+'">';
          s+='<rect x="'+kx+'" y="'+ky+'" width="'+(cw-4)+'" height="'+kh+'" fill="transparent"><title>'+escAttr(nd.nombre)+' · '+escAttr((TYPE[nd.tipo]||['',''])[1])+' · '+(k.h||1)+'U</title></rect>';
          s+='<rect x="'+kx+'" y="'+ky+'" width="4" height="'+kh+'" rx="1.5" fill="'+(col(nd)||'#64748b')+'"/>';
          var nmk=String(nd.nombre||'');
          var maxc=Math.max(6,Math.floor((cw-24)/6.2)); if(nmk.length>maxc)nmk=nmk.slice(0,maxc-1)+'…';
          s+='<text x="'+(kx+10)+'" y="'+(ky+kh/2+kfs/3)+'" class="cabn2" style="font-size:'+kfs.toFixed(1)+'px">'+escAttr(nmk)+'</text>';
          s+='<text class="cabxx" data-kid="'+idx+':'+ki+'" x="'+(kx+cw-12)+'" y="'+(ky+kh/2+3.2)+'" text-anchor="end" style="font-size:'+Math.max(7,Math.min(11,kh-2)).toFixed(1)+'px">✕</text>';
          // puertos numerados (mismo estilo que el patch), si hay sitio
          if(kh>=24 && cw>=130){
            s+=portStrip(kx+cw*0.46, kx+cw-26, ky+2, kh-4, nd.id);
          }
          s+='</g>';
        });
        s+='<rect x="'+(X0+4)+'" y="'+(y+hh-5)+'" width="'+(W-8)+'" height="5" rx="1.5" fill="#2a3d57" stroke="#5d7594" stroke-width=".7" opacity=".95"/>';
        s+='<text x="'+(X0+W-14)+'" y="'+(y+hh-7.5)+'" class="cabi" text-anchor="end" opacity=".7">repisa</text>';
        if(!kids.length){
          s+='<text x="'+(X0+W/2)+'" y="'+(y+hh/2+2)+'" class="cabi" text-anchor="middle">bandeja vacia — pulsa "＋ equipo"</text>';
        }
        s+=hdr;
        s+=plus;
      } else {
        s+=hdr;
      }
      s+='</g>';
    } else if(it.k==='pp'){
      var per=Math.max(6,Math.min(48,it.ppr||24));
      var total=Math.max(per,Math.min(per*8,it.pt||(per*(it.u||1))));
      var filas=Math.max(1,Math.ceil(total/per));
      it.u=filas;
      var WPP=W;
      s+='<g class="armitem pp" data-idx="'+idx+'" data-pp="1" data-y="'+y+'">';
      // chapa frontal
      s+='<rect x="'+X0+'" y="'+y+'" width="'+WPP+'" height="'+hh+'" rx="3" fill="#1b2a42" stroke="#5a7699" stroke-width="1.2"/>';
      s+='<rect x="'+(X0+3)+'" y="'+(y+2)+'" width="'+(WPP-6)+'" height="'+(hh-4)+'" rx="2" fill="#0e1a2b" opacity=".5"/>';
      // orejas y tornillos
      s+='<rect x="'+(X0-6)+'" y="'+(y+hh/2-7)+'" width="8" height="14" rx="1.5" fill="#243449" stroke="#5a7699" stroke-width=".8"/>';
      s+='<rect x="'+(X0+WPP-2)+'" y="'+(y+hh/2-7)+'" width="8" height="14" rx="1.5" fill="#243449" stroke="#5a7699" stroke-width=".8"/>';
      s+='<circle cx="'+(X0-2)+'" cy="'+(y+hh/2)+'" r="1.8" fill="#93a9c6"/>';
      s+='<circle cx="'+(X0+WPP+2)+'" cy="'+(y+hh/2)+'" r="1.8" fill="#93a9c6"/>';
      // rotulos: nombre + U + puertos (todo clicable)
      var pn=String(it.n||('Patch '+total+'p')); if(pn.length>22)pn=pn.slice(0,21)+'…';
      s+='<text class="cabn2 armcfg" data-cfg="'+idx+'" x="'+(X0+14)+'" y="'+(y+13)+'" title="Configurar este patch panel">'+escAttr(pn)+'</text>';
      s+='<text class="armu armcfg" data-cfg="'+idx+'" x="'+(X0+14)+'" y="'+(y+26)+'" title="Configurar este patch panel">'+filas+'U · '+per+' por fila · '+total+'</text>';
      // controles en el margen derecho, dentro de la chapa
      var cy=y+Math.min(hh-10,filas>1?26:hh/2+4);
      s+='<text class="cabbulk" data-bulk="'+idx+'" x="'+(X0+WPP-72)+'" y="'+cy+'" title="Enlazar los puertos con el mismo número de un switch">⚡</text>';
      s+='<text class="cabxx" data-del="'+idx+'" x="'+(X0+WPP-12)+'" y="'+cy+'" text-anchor="end" title="Quitar">✕</text>';
      // puertos
      var px0=X0+140, pfin=X0+WPP-86, huecoG=10;
      var pwFull=(pfin-px0-huecoG)/per;
      var pw=Math.min(18,pwFull);
      var blockW=pw*per+huecoG;
      var ox=px0+Math.max(0,(pfin-px0-blockW)/2);
      var rowH=(hh-4)/filas, stripH=7;
      var sockH=Math.max(7,Math.min(16,rowH-stripH-2));
      for(var p=1;p<=total;p++){
        var r2=Math.floor((p-1)/per), c=(p-1)%per;
        var ry=y+2+r2*rowH + (rowH-sockH-stripH-2)/2;
        if(c===0){
          s+='<rect x="'+ox+'" y="'+(ry+sockH+1).toFixed(1)+'" width="'+blockW+'" height="'+stripH+'" rx="1" fill="#c9d4e2" opacity=".92"/>';
        }
        var pnid=it.nid;
        var ea=null, eb=null;
        if(pnid){
          S.doc.edges.forEach(function(x){
            if(!((x.s===pnid&&x.pA===p)||(x.t===pnid&&x.pB===p)))return;
            if(x.pside==='b')eb=x;
            else if(x.pside==='a')ea=x;
            else if(!ea)ea=x; else if(!eb)eb=x;
          });
        }
        var ee=ea||eb;
        var oth=ee?(S.byId[ee.s===pnid?ee.t:ee.s]||{}):null;
        var ca=ea?(cabColor(ea)||'#4f8cff'):'', cb=eb?(cabColor(eb)||'#4f8cff'):'';
        var bx2=ox+c*pw+(c>=Math.ceil(per/2)?huecoG:0);
        var w2=Math.max(4,pw-2.6);
        var hh2=sockH/2;
        s+='<rect class="armport'+(ee?' on':'')+'" data-pp="'+idx+'" data-p="'+p+'" x="'+(bx2+1.2).toFixed(1)+'" y="'+ry.toFixed(1)+'" width="'+w2.toFixed(1)+'" height="'+sockH.toFixed(1)+'" rx="1.6"'+
           '><title>'+escAttr(_ptit(it,p,ee,pnid,oth))+'</title></rect>';
        // mitad de arriba = trasera (equipo), mitad de abajo = delantera (switch)
        if(ca)s+='<rect x="'+(bx2+1.2).toFixed(1)+'" y="'+ry.toFixed(1)+'" width="'+w2.toFixed(1)+'" height="'+hh2.toFixed(1)+'" rx="1.2" fill="'+ca+'" fill-opacity=".95" pointer-events="none"/>';
        if(cb)s+='<rect x="'+(bx2+1.2).toFixed(1)+'" y="'+(ry+hh2).toFixed(1)+'" width="'+w2.toFixed(1)+'" height="'+hh2.toFixed(1)+'" rx="1.2" fill="'+cb+'" fill-opacity=".95" pointer-events="none"/>';
        s+='<text x="'+(bx2+pw/2-1.2).toFixed(1)+'" y="'+(ry+sockH+stripH-1.4).toFixed(1)+'" class="cabpn2" text-anchor="middle">'+p+'</text>';
      }
      s+='</g>';
    } else {
      var n=S.byId[it.id];
      if(!n){ return; }
      var c=col(n);
      s+='<g class="armitem" data-idx="'+idx+'" data-id="'+n.id+'" data-y="'+y+'">';
      s+='<rect x="'+X0+'" y="'+y+'" width="'+W+'" height="'+hh+'" rx="4" fill="#132239" stroke="#2b4368"/>';
      s+='<rect x="'+X0+'" y="'+y+'" width="5" height="'+hh+'" rx="2" fill="'+c+'"/>';
      var nm=String(n.nombre||'');
      var maxc=hh>26?26:24; if(nm.length>maxc)nm=nm.slice(0,maxc-1)+'…';
      var baseY=y+(hh>26?13:Math.min(hh-4,Math.round(hh/2+3.5)));
      // nombre a la izquierda, con hueco reservado
      s+='<text x="'+(X0+12)+'" y="'+baseY+'" class="cabn">'+escAttr(nm)+'<title>'+escAttr(n.nombre)+' · '+escAttr((TYPE[n.tipo]||['',''])[1])+'</title></text>';
      // tira de puertos numerados (mismo estilo que el patch)
      var _dk=(n.disks||[]).filter(Boolean);
      var _bays=Math.max(parseInt(n.bays,10)||0,_dk.length);
      var _res=0;
      if(_bays){
        _res=Math.min(_bays,10)*7+8;
        s+=diskStrip(X0+W-84-_res+4, X0+W-84, y+3, hh-6, n);
      }
      s+=portStrip(X0+200, X0+W-84-_res, y+2, hh-4, n.id);
      // altura y quitar, en el margen derecho
      s+='<text class="armu" data-hu="'+idx+'" x="'+(X0+W-70)+'" y="'+baseY+'" title="Altura en U. Clic para cambiarla.">'+h+'U</text>';
      s+='<text class="cabxx" data-del="'+idx+'" x="'+(X0+W-14)+'" y="'+baseY+'" text-anchor="end" title="Quitar">✕</text>';
      s+='</g>';
    }
  });
  s+='</svg></div>';
  wrap.innerHTML=head+s;
  bindArmarios();
}


export function colision(r,it){
  var occ=rackOcupados(r,it);
  var top=(it.u0||1)+(it.u||1)-1;
  for(var u=it.u0||1;u<=top;u++){ if(occ[u])return true; }
  return false;
}
export function ajustarU(r,v){
  var occ={}, out=[], fuera=[];
  function marca(it){ var h=it.u||1; for(var k=0;k<h;k++) occ[(it.u0||1)+k]=1; }
  r.items.forEach(function(it){
    var h=it.u||1;
    if((it.u0||1)+h-1<=v){ out.push(it); marca(it); } else fuera.push(it);
  });
  var perdidos=0;
  fuera.forEach(function(it){
    var h=it.u||1, u0=0;
    for(var u=v-h+1;u>=1;u--){
      var libre=true;
      for(var k=0;k<h;k++){ if(occ[u+k]){ libre=false; break; } }
      if(libre){ u0=u; break; }
    }
    if(!u0){ perdidos++; return; }
    it.u0=u0; out.push(it); marca(it);
  });
  r.u=v; r.items=out;
  return perdidos;
}

export function bindArmarios(){
  var r=currentRack(); if(!r)return;
  Array.prototype.forEach.call(document.querySelectorAll('[data-rm]'),function(b){
    b.onclick=function(){ state.rackMode=b.getAttribute('data-rm'); renderRack(); };
  });
  Array.prototype.forEach.call(document.querySelectorAll('.cabbulk'),function(x){
    x.addEventListener('click',function(ev){ ev.stopPropagation(); enlazarPatchCompleto(+x.getAttribute('data-bulk')); });
  });
  var sel=document.getElementById('rksel');
  if(sel)sel.onchange=function(){ state.rackId=sel.value; renderArmarios(); };
  var nm=document.getElementById('rkname');
  if(nm)nm.onchange=function(){ r.n=nm.value.trim()||'Armario'; save(); renderArmarios(); };
  var ku=document.getElementById('rku');
  if(ku)ku.onchange=function(){
    var v=Math.max(6,Math.min(48,parseInt(ku.value)||42));
    var perdidos=ajustarU(r,v);
    if(perdidos) alert('Se han quedado fuera '+perdidos+' equipos: no caben en '+v+'U.');
    save(); renderArmarios();
  };
  var add=document.getElementById('armadd');
  if(add)add.onchange=function(){
    var id=add.value; if(!id)return;
    var n=S.byId[id]; if(!n)return;
    var h=rackUOf(n), occ=rackOcupados(r,null), u0=0;
    for(var u=r.u-h+1;u>=1;u--){
      var libre=true;
      for(var k=0;k<h;k++){ if(occ[u+k]){ libre=false; break; } }
      if(libre){ u0=u; break; }
    }
    if(!u0){ alert('No cabe en este armario. Sube el número de U o crea otro armario.'); return; }
    r.items.push({k:'dev',id:id,u0:u0,u:h});
    save(); renderArmarios();
  };
  var pp=document.getElementById('rkpp');
  if(pp)pp.onclick=function(){
    var occ=rackOcupados(r,null), u0=0;
    for(var u=r.u;u>=1;u--){ if(!occ[u]){ u0=u; break; } }
    if(!u0){ alert('No quedan huecos libres.'); return; }
    var nvo={k:'pp',n:'Patch '+(r.items.filter(function(x){return x.k==='pp';}).length+1),u0:u0,u:1,ppr:24,pt:24,links:{}};
    r.items.push(nvo);
    try{ ppMakeNode(nvo); }catch(e){}
    save(); renderArmarios(); render(); renderList();
  };
  RACK.querySelectorAll('[data-hu]').forEach(function(el){
    el.onclick=function(ev){
      ev.stopPropagation();
      var i2=+el.getAttribute('data-hu'), it=r.items[i2]; if(!it)return;
      var maxU=it.k==='pp'?6:8;
      var def=it.u||1;
      var v=prompt('Altura en U (1-'+maxU+'):', def);
      if(v===null)return;
      var nu=parseInt(v,10); if(!nu||nu<1)nu=1; if(nu>maxU)nu=maxU;
      var viejo=it.u||1;
      it.u=nu;
      var fuera=colision(r,it);
      if(fuera){ it.u=viejo; alert('No cabe: hay algo justo encima. Mueve ese elemento primero.'); return; }
      if(it.k==='dev' && S.byId[it.id]) S.byId[it.id].u=nu;
      save(); renderArmarios();
    };
  });
  RACK.querySelectorAll('[data-ppn]').forEach(function(el){
    el.onclick=function(ev){
      ev.stopPropagation();
      var i2=+el.getAttribute('data-ppn'), it=r.items[i2]; if(!it)return;
      var v=prompt('Puertos por fila del patch panel (6-48):', it.ppr||24);
      if(v===null)return;
      var n2=parseInt(v,10); if(!n2||n2<6)n2=6; if(n2>48)n2=48;
      it.ppr=n2; save(); renderArmarios();
    };
  });
  var acSel=document.getElementById('armacc');
  if(acSel)acSel.onchange=function(){
    var k=acSel.value; if(!k)return;
    var ac=accById(k), h=ac.u||1;
    var occ=rackOcupados(r,null), u0=0;
    for(var u=r.u-h+1;u>=1;u--){
      var libre=true;
      for(var j=0;j<h;j++){ if(occ[u+j]){ libre=false; break; } }
      if(libre){ u0=u; break; }
    }
    if(!u0){ alert('No hay hueco libre para '+ac.n+'.'); return; }
    r.items.push({k:'acc',acc:k,n:ac.n,u:h,u0:u0});
    save(); renderArmarios();
  };
  var nw=document.getElementById('rknew');
  if(nw)nw.onclick=function(){
    var id='rk'+Date.now().toString(36);
    S.doc.racks.push({id:id,n:'Armario '+(S.doc.racks.length+1),u:42,items:[]});
    state.rackId=id; save(); renderArmarios();
  };
  var del=document.getElementById('rkdel');
  if(del)del.onclick=function(){
    if(S.doc.racks.length<2){ alert('Debe quedar al menos un armario.'); return; }
    if(!confirm('¿Borrar el armario «'+r.n+'»? Los equipos siguen en el mapa.'))return;
    S.doc.racks=S.doc.racks.filter(function(x){return x.id!==r.id;});
    state.rackId=S.doc.racks[0].id; save(); renderArmarios();
  };
  var png=document.getElementById('rkpng2');
  if(png)png.onclick=function(){ exportRackPNG(); };

  // quitar elemento
  Array.prototype.forEach.call(document.querySelectorAll('.armitem [data-del]'),function(x){
    x.addEventListener('click',function(ev){
      ev.stopPropagation();
      var i=+x.getAttribute('data-del');
      var fuera=r.items[i];
      if(fuera&&fuera.k==='pp'){ try{ ppDropNode(fuera); }catch(e){} }
      r.items.splice(i,1); save(); renderArmarios(); render(); renderList();
    });
  });

  // arrastrar elementos en vertical
  Array.prototype.forEach.call(document.querySelectorAll('.armitem'),function(g){
    g.addEventListener('mousedown',function(ev){
      if(ev.target.closest('[data-del]'))return;
      if(ev.target.closest('.armkid'))return;
      if(ev.target.closest('.armport'))return;
      if(ev.target.closest('.devport'))return;
      if(ev.target.closest('[data-hu],[data-ppn],[data-bulk],[data-del],[data-cfg]'))return;
      ev.preventDefault();
      var idx=+g.getAttribute('data-idx');
      var it=r.items[idx]; if(!it)return;
      var y0=ev.clientY, u0=it.u0, movido=false;
      function mm(e2){
        var dy=e2.clientY-y0;
        if(Math.abs(dy)>3){ movido=true; g.setAttribute('transform','translate(0,'+dy+')'); g.style.opacity=.8; }
      }
      function mu(e2){
        window.removeEventListener('mousemove',mm); window.removeEventListener('mouseup',mu);
        g.removeAttribute('transform'); g.style.opacity='';
        if(!movido){ state.rackSelItem=idx; renderArmarios(); return; }
        var svgEl=g.ownerSVGElement||document.querySelector('.cabsvg');
        var esc=1;
        try{ esc=svgEl.getBoundingClientRect().width/(svgEl.viewBox.baseVal.width||830); }catch(e){}
        var Upx=Math.max(10,42*(esc||1));
        var pasos=Math.round((e2.clientY-y0)/Upx);
        var nuevo=Math.max(1,Math.min(r.u-(it.u||1)+1, u0-pasos));
        if(nuevo===u0)return;
        var prueba={k:it.k,id:it.id,u0:nuevo,u:it.u};
        var occ=rackOcupados(r,it); var choque=false;
        for(var k=0;k<(it.u||1);k++){ if(occ[nuevo+k]){ choque=true; break; } }
        if(choque){ alert('Ese hueco está ocupado.'); return; }
        it.u0=nuevo; save(); renderArmarios();
      }
      window.addEventListener('mousemove',mm); window.addEventListener('mouseup',mu);
    });
  });

  // los clics en puertos se gestionan en 08c-conexiones.js (ventana de enlace)
}

// rellena de una vez los 24 puertos de un patch panel con el mismo número de puerto del switch
export function enlazarPatchCompleto(itIdx){
  var r=currentRack(); if(!r)return;
  var it=r.items[itIdx]; if(!it||it.k!=='pp')return;
  var sws=S.nodes.filter(function(n){return n.tipo==='switch';});
  if(!sws.length){ alert('No hay switches.'); return; }
  var nombres=sws.map(function(s,i2){return (i2+1)+') '+s.nombre+' ('+capFor(s.id)+' puertos)';}).join('\n');
  var p2=prompt('Enlazar todos los puertos con el switch n\u00ba:\n\n'+nombres,'1');
  if(p2===null)return;
  var sw=sws[parseInt(p2)-1]||sws[0];
  var nd=it.nid&&S.byId[it.nid];
  if(!nd){ try{ nd=ppMakeNode(it); }catch(e){ return; } }
  var t2=ppTotalOf(it), cap=Math.min(t2.tot, parseInt(sw.puertos)||capFor(sw.id));
  // el switch va en la parte delantera de cada puerto; la trasera (equipo) se respeta
  it.links=it.links||{};
  for(var q=1;q<=cap;q++){
    var lk=it.links[q]||{a:null,b:null};
    lk.b={devId:sw.id,port:q};
    it.links[q]=lk;
  }
  Object.keys(it.links).forEach(function(p){
    var l=it.links[p]; if(!l)return;
    if(+p>cap)l.b=null;
    if(!l.a&&!l.b) delete it.links[p];
  });
  ppApplyLinks(it);
  save(); renderArmarios(); render(); renderList();
}

// texto del tooltip flotante al pasar el raton por un puerto del armario
export function portTip(el){
  if(!el||!el.getAttribute)return '';
  var p=+el.getAttribute('data-p')||0;
  if(el.classList&&el.classList.contains('devport')){
    var id=el.getAttribute('data-dp');
    var n=S.byId[id]||{};
    var eds=S.doc.edges.filter(function(x){return (x.s===id&&x.pA===p)||(x.t===id&&x.pB===p);});
    var l=eds.map(function(x){var o=S.byId[x.s===id?x.t:x.s]||{};return '\u2192 '+(o.nombre||'?')+' P'+(x.s===id?x.pB:x.pA);});
    return '<b>'+escAttr(n.nombre||'?')+' \u00b7 P'+p+'</b><span>'+(l.length?l.join('<br>'):'libre')+'</span>';
  }
  if(el.classList&&el.classList.contains('armport')){
    var idx=+el.getAttribute('data-pp');
    var sv=el.closest('.cabsvg'), rid=sv?sv.getAttribute('data-rid'):'';
    var r=(S.doc.racks||[]).filter(function(x){return x.id===rid;})[0];
    var it=r&&r.items[idx]; if(!it)return '';
    var lk=(it.links||{})[p]||null;
    var nm=function(x){return x?((S.byId[x.devId]||{}).nombre||'?')+' P'+x.port:'libre';};
    return '<b>'+escAttr(it.n||'Patch')+' \u00b7 P'+p+'</b><span>trasera: '+nm(lk&&lk.a)+'<br>delantera: '+nm(lk&&lk.b)+'</span>';
  }
  return '';
}

// puertos del otro extremo de un puerto del armario (para marcarlos al pasar el raton)
export function portPeers(el){
  var out=[];
  if(!el||!el.getAttribute)return out;
  var p=+el.getAttribute('data-p')||0;
  if(el.classList&&el.classList.contains('devport')){
    var id=el.getAttribute('data-dp');
    S.doc.edges.forEach(function(x){
      if(x.s===id&&x.pA===p) out.push({nodeId:x.t,port:x.pB});
      else if(x.t===id&&x.pB===p) out.push({nodeId:x.s,port:x.pA});
    });
  } else if(el.classList&&el.classList.contains('armport')){
    var idx=+el.getAttribute('data-pp');
    var sv=el.closest('.cabsvg'), rid=sv?sv.getAttribute('data-rid'):'';
    var r=(S.doc.racks||[]).filter(function(x){return x.id===rid;})[0];
    var it=r&&r.items[idx];
    var lk=it&&(it.links||{})[p];
    if(lk){ if(lk.a&&lk.a.devId)out.push({nodeId:lk.a.devId,port:lk.a.port}); if(lk.b&&lk.b.devId)out.push({nodeId:lk.b.devId,port:lk.b.port}); }
  }
  return out;
}
// pinta el puerto del otro extremo
export function markPeers(el){
  clearPeers();
  if(!el)return;
  portPeers(el).forEach(function(pe){
    if(!pe||!pe.port)return;
    var q=document.querySelector('.devport[data-dp="'+pe.nodeId+'"][data-p="'+pe.port+'"]');
    if(q){ q.classList.add('portpeer'); return; }
    // si el otro extremo es un patch, su puerto esta en el armario
    (S.doc.racks||[]).forEach(function(r){
      (r.items||[]).forEach(function(it,i){
        if(it.k!=="pp"||it.nid!==pe.nodeId)return;
        var w=document.querySelector('.armport[data-pp="'+i+'"][data-p="'+pe.port+'"]');
        if(w)w.classList.add('portpeer');
      });
    });
  });
}
export function clearPeers(){
  var l=document.querySelectorAll('.portpeer');
  for(var i=0;i<l.length;i++)l[i].classList.remove('portpeer');
}
