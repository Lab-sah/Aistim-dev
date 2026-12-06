// ==UserScript==
// @name         ERZAP - Tombol Profil (popup kartu ID) di bawah Lihat
// @namespace    erzap-profil-button
// @version      2.7.0
// @description  Ikon profil di bawah tombol "Lihat" pada Daftar Data Pelanggan; klik untuk membuka popup kartu ID dengan QR kode pelanggan sebagai foto. Kartu punya tombol Data Poin (popup riwayat poin, filter periode/operator, statistik per jenis). Pemisah ribuan di tabel dan filter. Akses lewat AKSES_JSON.
// @match        https://*.erzap.com/pelanggans*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  // ====== HAK AKSES & FITUR (JSON) ======
  // "public"  -> fitur yang boleh dipakai SEMUA user.
  // "private" -> fitur yang HANYA boleh dipakai role yang punya fitur itu (atau "*" = semua).
  // Fitur: profilKartu (ikon profil + kartu pelanggan), dataPoin (tombol Data Poin di kartu).
  // "role"    -> "nama" = teks yang dicocokkan dengan #info_kasir (tanpa membedakan huruf besar/kecil, cukup sebagian nama),
  //              "fitur" = fitur private yang boleh dipakai role itu.
  // Saat ini kedua fitur "public" (semua user). Untuk membatasi: pindahkan nama fitur ke "private" lalu isi "role".
  // Catatan: ini hanya pengaturan tampilan di browser, BUKAN pengamanan.
  // Jika JSON salah ketik, akses ditutup (kedua fitur tidak dipasang).
  const AKSES_JSON = `{
    "public": ["profilKartu", "dataPoin"],
    "private": [],
    "role": {
      "pusat": {
        "nama": ["SURYO", "SENTOT", "PUGUH", "DIMAS", "MANAJEMEN PUSAT"],
        "fitur": ["*"]
      }
    }
  }`;
  const rapihNama = (t) => (t || '').replace(/\s+/g, ' ').trim();
  function bacaAkses() {
    try {
      const a = JSON.parse(AKSES_JSON) || {};
      const role = a.role && typeof a.role === 'object' ? a.role : {};
      return {
        public: Array.isArray(a.public) ? a.public.map(String) : [],
        role: Object.keys(role).map((k) => {
          const r = role[k] || {};
          return {
            nama: Array.isArray(r.nama) ? r.nama.map(String) : [],
            fitur: Array.isArray(r.fitur) ? r.fitur.map(String) : [],
          };
        }),
      };
    } catch (err) {
      console.error('[pelanggan.js] AKSES_JSON tidak valid -> akses ditutup:', err.message);
      return { public: [], role: [] };
    }
  }
  const AKSES = bacaAkses();
  // Cadangan bila #info_kasir tidak ada: elemen daun berpola "NAMA (JABATAN)", mis. "SENTOT ARI HANDOKO (STAF IT)"
  const RE_LABEL_USER = /^[A-Z][A-Z.' -]{2,60}\([^()]{2,40}\)$/;
  function namaUser() {
    const kasir = document.getElementById('info_kasir');
    if (kasir) return rapihNama(kasir.textContent).toLowerCase();
    for (const e of document.querySelectorAll('label, a, span, div, button')) {
      if (e.children.length) continue;
      const t = rapihNama(e.textContent);
      if (RE_LABEL_USER.test(t)) return t.toLowerCase();
    }
    return '';
  }
  // true = boleh, false = tidak boleh, null = nama kasir belum terbaca (nama bisa dimuat belakangan)
  function cekAkses(fitur) {
    if (AKSES.public.indexOf(fitur) !== -1) return true;
    const n = namaUser();
    if (!n) return null;
    for (const r of AKSES.role) {
      if (r.nama.some((u) => n.indexOf(u.toLowerCase()) !== -1)) return r.fitur.indexOf('*') !== -1 || r.fitur.indexOf(fitur) !== -1;
    }
    return false;
  }

  // QR Code Generator (c) Kazuhiko Arase, MIT License - http://www.d-project.com/
  // Disematkan langsung agar script tidak bergantung pada library dari luar.
  const qrcode = (function () {
    var qrcode=function(){var t=function(t,r){var e=t,n=g[r],o=null,i=0,a=null,u=[],f={},c=function(t,r){o=function(t){for(var r=new Array(t),e=0;e<t;e+=1){r[e]=new Array(t);for(var n=0;n<t;n+=1)r[e][n]=null}return r}(i=4*e+17),l(0,0),l(i-7,0),l(0,i-7),s(),h(),d(t,r),e>=7&&v(t),null==a&&(a=p(e,n,u)),w(a,r)},l=function(t,r){for(var e=-1;e<=7;e+=1)if(!(t+e<=-1||i<=t+e))for(var n=-1;n<=7;n+=1)r+n<=-1||i<=r+n||(o[t+e][r+n]=0<=e&&e<=6&&(0==n||6==n)||0<=n&&n<=6&&(0==e||6==e)||2<=e&&e<=4&&2<=n&&n<=4)},h=function(){for(var t=8;t<i-8;t+=1)null==o[t][6]&&(o[t][6]=t%2==0);for(var r=8;r<i-8;r+=1)null==o[6][r]&&(o[6][r]=r%2==0)},s=function(){for(var t=B.getPatternPosition(e),r=0;r<t.length;r+=1)for(var n=0;n<t.length;n+=1){var i=t[r],a=t[n];if(null==o[i][a])for(var u=-2;u<=2;u+=1)for(var f=-2;f<=2;f+=1)o[i+u][a+f]=-2==u||2==u||-2==f||2==f||0==u&&0==f}},v=function(t){for(var r=B.getBCHTypeNumber(e),n=0;n<18;n+=1){var a=!t&&1==(r>>n&1);o[Math.floor(n/3)][n%3+i-8-3]=a}for(n=0;n<18;n+=1){a=!t&&1==(r>>n&1);o[n%3+i-8-3][Math.floor(n/3)]=a}},d=function(t,r){for(var e=n<<3|r,a=B.getBCHTypeInfo(e),u=0;u<15;u+=1){var f=!t&&1==(a>>u&1);u<6?o[u][8]=f:u<8?o[u+1][8]=f:o[i-15+u][8]=f}for(u=0;u<15;u+=1){f=!t&&1==(a>>u&1);u<8?o[8][i-u-1]=f:u<9?o[8][15-u-1+1]=f:o[8][15-u-1]=f}o[i-8][8]=!t},w=function(t,r){for(var e=-1,n=i-1,a=7,u=0,f=B.getMaskFunction(r),c=i-1;c>0;c-=2)for(6==c&&(c-=1);;){for(var g=0;g<2;g+=1)if(null==o[n][c-g]){var l=!1;u<t.length&&(l=1==(t[u]>>>a&1)),f(n,c-g)&&(l=!l),o[n][c-g]=l,-1==(a-=1)&&(u+=1,a=7)}if((n+=e)<0||i<=n){n-=e,e=-e;break}}},p=function(t,r,e){for(var n=A.getRSBlocks(t,r),o=b(),i=0;i<e.length;i+=1){var a=e[i];o.put(a.getMode(),4),o.put(a.getLength(),B.getLengthInBits(a.getMode(),t)),a.write(o)}var u=0;for(i=0;i<n.length;i+=1)u+=n[i].dataCount;if(o.getLengthInBits()>8*u)throw"code length overflow. ("+o.getLengthInBits()+">"+8*u+")";for(o.getLengthInBits()+4<=8*u&&o.put(0,4);o.getLengthInBits()%8!=0;)o.putBit(!1);for(;!(o.getLengthInBits()>=8*u||(o.put(236,8),o.getLengthInBits()>=8*u));)o.put(17,8);return function(t,r){for(var e=0,n=0,o=0,i=new Array(r.length),a=new Array(r.length),u=0;u<r.length;u+=1){var f=r[u].dataCount,c=r[u].totalCount-f;n=Math.max(n,f),o=Math.max(o,c),i[u]=new Array(f);for(var g=0;g<i[u].length;g+=1)i[u][g]=255&t.getBuffer()[g+e];e+=f;var l=B.getErrorCorrectPolynomial(c),h=k(i[u],l.getLength()-1).mod(l);for(a[u]=new Array(l.getLength()-1),g=0;g<a[u].length;g+=1){var s=g+h.getLength()-a[u].length;a[u][g]=s>=0?h.getAt(s):0}}var v=0;for(g=0;g<r.length;g+=1)v+=r[g].totalCount;var d=new Array(v),w=0;for(g=0;g<n;g+=1)for(u=0;u<r.length;u+=1)g<i[u].length&&(d[w]=i[u][g],w+=1);for(g=0;g<o;g+=1)for(u=0;u<r.length;u+=1)g<a[u].length&&(d[w]=a[u][g],w+=1);return d}(o,n)};f.addData=function(t,r){var e=null;switch(r=r||"Byte"){case"Numeric":e=M(t);break;case"Alphanumeric":e=x(t);break;case"Byte":e=m(t);break;case"Kanji":e=L(t);break;default:throw"mode:"+r}u.push(e),a=null},f.isDark=function(t,r){if(t<0||i<=t||r<0||i<=r)throw t+","+r;return o[t][r]},f.getModuleCount=function(){return i},f.make=function(){if(e<1){for(var t=1;t<40;t++){for(var r=A.getRSBlocks(t,n),o=b(),i=0;i<u.length;i++){var a=u[i];o.put(a.getMode(),4),o.put(a.getLength(),B.getLengthInBits(a.getMode(),t)),a.write(o)}var g=0;for(i=0;i<r.length;i++)g+=r[i].dataCount;if(o.getLengthInBits()<=8*g)break}e=t}c(!1,function(){for(var t=0,r=0,e=0;e<8;e+=1){c(!0,e);var n=B.getLostPoint(f);(0==e||t>n)&&(t=n,r=e)}return r}())},f.createTableTag=function(t,r){t=t||2;var e="";e+='<table style="',e+=" border-width: 0px; border-style: none;",e+=" border-collapse: collapse;",e+=" padding: 0px; margin: "+(r=void 0===r?4*t:r)+"px;",e+='">',e+="<tbody>";for(var n=0;n<f.getModuleCount();n+=1){e+="<tr>";for(var o=0;o<f.getModuleCount();o+=1)e+='<td style="',e+=" border-width: 0px; border-style: none;",e+=" border-collapse: collapse;",e+=" padding: 0px; margin: 0px;",e+=" width: "+t+"px;",e+=" height: "+t+"px;",e+=" background-color: ",e+=f.isDark(n,o)?"#000000":"#ffffff",e+=";",e+='"/>';e+="</tr>"}return e+="</tbody>",e+="</table>"},f.createSvgTag=function(t,r,e,n){var o={};"object"==typeof arguments[0]&&(t=(o=arguments[0]).cellSize,r=o.margin,e=o.alt,n=o.title),t=t||2,r=void 0===r?4*t:r,(e="string"==typeof e?{text:e}:e||{}).text=e.text||null,e.id=e.text?e.id||"qrcode-description":null,(n="string"==typeof n?{text:n}:n||{}).text=n.text||null,n.id=n.text?n.id||"qrcode-title":null;var i,a,u,c,g=f.getModuleCount()*t+2*r,l="";for(c="l"+t+",0 0,"+t+" -"+t+",0 0,-"+t+"z ",l+='<svg version="1.1" xmlns="http://www.w3.org/2000/svg"',l+=o.scalable?"":' width="'+g+'px" height="'+g+'px"',l+=' viewBox="0 0 '+g+" "+g+'" ',l+=' preserveAspectRatio="xMinYMin meet"',l+=n.text||e.text?' role="img" aria-labelledby="'+y([n.id,e.id].join(" ").trim())+'"':"",l+=">",l+=n.text?'<title id="'+y(n.id)+'">'+y(n.text)+"</title>":"",l+=e.text?'<description id="'+y(e.id)+'">'+y(e.text)+"</description>":"",l+='<rect width="100%" height="100%" fill="white" cx="0" cy="0"/>',l+='<path d="',a=0;a<f.getModuleCount();a+=1)for(u=a*t+r,i=0;i<f.getModuleCount();i+=1)f.isDark(a,i)&&(l+="M"+(i*t+r)+","+u+c);return l+='" stroke="transparent" fill="black"/>',l+="</svg>"},f.createDataURL=function(t,r){t=t||2,r=void 0===r?4*t:r;var e=f.getModuleCount()*t+2*r,n=r,o=e-r;return I(e,e,function(r,e){if(n<=r&&r<o&&n<=e&&e<o){var i=Math.floor((r-n)/t),a=Math.floor((e-n)/t);return f.isDark(a,i)?0:1}return 1})},f.createImgTag=function(t,r,e){t=t||2,r=void 0===r?4*t:r;var n=f.getModuleCount()*t+2*r,o="";return o+="<img",o+=' src="',o+=f.createDataURL(t,r),o+='"',o+=' width="',o+=n,o+='"',o+=' height="',o+=n,o+='"',e&&(o+=' alt="',o+=y(e),o+='"'),o+="/>"};var y=function(t){for(var r="",e=0;e<t.length;e+=1){var n=t.charAt(e);switch(n){case"<":r+="&lt;";break;case">":r+="&gt;";break;case"&":r+="&amp;";break;case'"':r+="&quot;";break;default:r+=n}}return r};return f.createASCII=function(t,r){if((t=t||1)<2)return function(t){t=void 0===t?2:t;var r,e,n,o,i,a=1*f.getModuleCount()+2*t,u=t,c=a-t,g={"██":"█","█ ":"▀"," █":"▄","  ":" "},l={"██":"▀","█ ":"▀"," █":" ","  ":" "},h="";for(r=0;r<a;r+=2){for(n=Math.floor((r-u)/1),o=Math.floor((r+1-u)/1),e=0;e<a;e+=1)i="█",u<=e&&e<c&&u<=r&&r<c&&f.isDark(n,Math.floor((e-u)/1))&&(i=" "),u<=e&&e<c&&u<=r+1&&r+1<c&&f.isDark(o,Math.floor((e-u)/1))?i+=" ":i+="█",h+=t<1&&r+1>=c?l[i]:g[i];h+="\n"}return a%2&&t>0?h.substring(0,h.length-a-1)+Array(a+1).join("▀"):h.substring(0,h.length-1)}(r);t-=1,r=void 0===r?2*t:r;var e,n,o,i,a=f.getModuleCount()*t+2*r,u=r,c=a-r,g=Array(t+1).join("██"),l=Array(t+1).join("  "),h="",s="";for(e=0;e<a;e+=1){for(o=Math.floor((e-u)/t),s="",n=0;n<a;n+=1)i=1,u<=n&&n<c&&u<=e&&e<c&&f.isDark(o,Math.floor((n-u)/t))&&(i=0),s+=i?g:l;for(o=0;o<t;o+=1)h+=s+"\n"}return h.substring(0,h.length-1)},f.renderTo2dContext=function(t,r){r=r||2;for(var e=f.getModuleCount(),n=0;n<e;n++)for(var o=0;o<e;o++)t.fillStyle=f.isDark(n,o)?"black":"white",t.fillRect(n*r,o*r,r,r)},f};t.stringToBytes=(t.stringToBytesFuncs={default:function(t){for(var r=[],e=0;e<t.length;e+=1){var n=t.charCodeAt(e);r.push(255&n)}return r}}).default,t.createStringToBytes=function(t,r){var e=function(){for(var e=S(t),n=function(){var t=e.read();if(-1==t)throw"eof";return t},o=0,i={};;){var a=e.read();if(-1==a)break;var u=n(),f=n()<<8|n();i[String.fromCharCode(a<<8|u)]=f,o+=1}if(o!=r)throw o+" != "+r;return i}(),n="?".charCodeAt(0);return function(t){for(var r=[],o=0;o<t.length;o+=1){var i=t.charCodeAt(o);if(i<128)r.push(i);else{var a=e[t.charAt(o)];"number"==typeof a?(255&a)==a?r.push(a):(r.push(a>>>8),r.push(255&a)):r.push(n)}}return r}};var r,e,n,o,i,a=1,u=2,f=4,c=8,g={L:1,M:0,Q:3,H:2},l=0,h=1,s=2,v=3,d=4,w=5,p=6,y=7,B=(r=[[],[6,18],[6,22],[6,26],[6,30],[6,34],[6,22,38],[6,24,42],[6,26,46],[6,28,50],[6,30,54],[6,32,58],[6,34,62],[6,26,46,66],[6,26,48,70],[6,26,50,74],[6,30,54,78],[6,30,56,82],[6,30,58,86],[6,34,62,90],[6,28,50,72,94],[6,26,50,74,98],[6,30,54,78,102],[6,28,54,80,106],[6,32,58,84,110],[6,30,58,86,114],[6,34,62,90,118],[6,26,50,74,98,122],[6,30,54,78,102,126],[6,26,52,78,104,130],[6,30,56,82,108,134],[6,34,60,86,112,138],[6,30,58,86,114,142],[6,34,62,90,118,146],[6,30,54,78,102,126,150],[6,24,50,76,102,128,154],[6,28,54,80,106,132,158],[6,32,58,84,110,136,162],[6,26,54,82,110,138,166],[6,30,58,86,114,142,170]],e=1335,n=7973,i=function(t){for(var r=0;0!=t;)r+=1,t>>>=1;return r},(o={}).getBCHTypeInfo=function(t){for(var r=t<<10;i(r)-i(e)>=0;)r^=e<<i(r)-i(e);return 21522^(t<<10|r)},o.getBCHTypeNumber=function(t){for(var r=t<<12;i(r)-i(n)>=0;)r^=n<<i(r)-i(n);return t<<12|r},o.getPatternPosition=function(t){return r[t-1]},o.getMaskFunction=function(t){switch(t){case l:return function(t,r){return(t+r)%2==0};case h:return function(t,r){return t%2==0};case s:return function(t,r){return r%3==0};case v:return function(t,r){return(t+r)%3==0};case d:return function(t,r){return(Math.floor(t/2)+Math.floor(r/3))%2==0};case w:return function(t,r){return t*r%2+t*r%3==0};case p:return function(t,r){return(t*r%2+t*r%3)%2==0};case y:return function(t,r){return(t*r%3+(t+r)%2)%2==0};default:throw"bad maskPattern:"+t}},o.getErrorCorrectPolynomial=function(t){for(var r=k([1],0),e=0;e<t;e+=1)r=r.multiply(k([1,C.gexp(e)],0));return r},o.getLengthInBits=function(t,r){if(1<=r&&r<10)switch(t){case a:return 10;case u:return 9;case f:case c:return 8;default:throw"mode:"+t}else if(r<27)switch(t){case a:return 12;case u:return 11;case f:return 16;case c:return 10;default:throw"mode:"+t}else{if(!(r<41))throw"type:"+r;switch(t){case a:return 14;case u:return 13;case f:return 16;case c:return 12;default:throw"mode:"+t}}},o.getLostPoint=function(t){for(var r=t.getModuleCount(),e=0,n=0;n<r;n+=1)for(var o=0;o<r;o+=1){for(var i=0,a=t.isDark(n,o),u=-1;u<=1;u+=1)if(!(n+u<0||r<=n+u))for(var f=-1;f<=1;f+=1)o+f<0||r<=o+f||0==u&&0==f||a==t.isDark(n+u,o+f)&&(i+=1);i>5&&(e+=3+i-5)}for(n=0;n<r-1;n+=1)for(o=0;o<r-1;o+=1){var c=0;t.isDark(n,o)&&(c+=1),t.isDark(n+1,o)&&(c+=1),t.isDark(n,o+1)&&(c+=1),t.isDark(n+1,o+1)&&(c+=1),0!=c&&4!=c||(e+=3)}for(n=0;n<r;n+=1)for(o=0;o<r-6;o+=1)t.isDark(n,o)&&!t.isDark(n,o+1)&&t.isDark(n,o+2)&&t.isDark(n,o+3)&&t.isDark(n,o+4)&&!t.isDark(n,o+5)&&t.isDark(n,o+6)&&(e+=40);for(o=0;o<r;o+=1)for(n=0;n<r-6;n+=1)t.isDark(n,o)&&!t.isDark(n+1,o)&&t.isDark(n+2,o)&&t.isDark(n+3,o)&&t.isDark(n+4,o)&&!t.isDark(n+5,o)&&t.isDark(n+6,o)&&(e+=40);var g=0;for(o=0;o<r;o+=1)for(n=0;n<r;n+=1)t.isDark(n,o)&&(g+=1);return e+=Math.abs(100*g/r/r-50)/5*10},o),C=function(){for(var t=new Array(256),r=new Array(256),e=0;e<8;e+=1)t[e]=1<<e;for(e=8;e<256;e+=1)t[e]=t[e-4]^t[e-5]^t[e-6]^t[e-8];for(e=0;e<255;e+=1)r[t[e]]=e;var n={glog:function(t){if(t<1)throw"glog("+t+")";return r[t]},gexp:function(r){for(;r<0;)r+=255;for(;r>=256;)r-=255;return t[r]}};return n}();function k(t,r){if(void 0===t.length)throw t.length+"/"+r;var e=function(){for(var e=0;e<t.length&&0==t[e];)e+=1;for(var n=new Array(t.length-e+r),o=0;o<t.length-e;o+=1)n[o]=t[o+e];return n}(),n={getAt:function(t){return e[t]},getLength:function(){return e.length},multiply:function(t){for(var r=new Array(n.getLength()+t.getLength()-1),e=0;e<n.getLength();e+=1)for(var o=0;o<t.getLength();o+=1)r[e+o]^=C.gexp(C.glog(n.getAt(e))+C.glog(t.getAt(o)));return k(r,0)},mod:function(t){if(n.getLength()-t.getLength()<0)return n;for(var r=C.glog(n.getAt(0))-C.glog(t.getAt(0)),e=new Array(n.getLength()),o=0;o<n.getLength();o+=1)e[o]=n.getAt(o);for(o=0;o<t.getLength();o+=1)e[o]^=C.gexp(C.glog(t.getAt(o))+r);return k(e,0).mod(t)}};return n}var A=function(){var t=[[1,26,19],[1,26,16],[1,26,13],[1,26,9],[1,44,34],[1,44,28],[1,44,22],[1,44,16],[1,70,55],[1,70,44],[2,35,17],[2,35,13],[1,100,80],[2,50,32],[2,50,24],[4,25,9],[1,134,108],[2,67,43],[2,33,15,2,34,16],[2,33,11,2,34,12],[2,86,68],[4,43,27],[4,43,19],[4,43,15],[2,98,78],[4,49,31],[2,32,14,4,33,15],[4,39,13,1,40,14],[2,121,97],[2,60,38,2,61,39],[4,40,18,2,41,19],[4,40,14,2,41,15],[2,146,116],[3,58,36,2,59,37],[4,36,16,4,37,17],[4,36,12,4,37,13],[2,86,68,2,87,69],[4,69,43,1,70,44],[6,43,19,2,44,20],[6,43,15,2,44,16],[4,101,81],[1,80,50,4,81,51],[4,50,22,4,51,23],[3,36,12,8,37,13],[2,116,92,2,117,93],[6,58,36,2,59,37],[4,46,20,6,47,21],[7,42,14,4,43,15],[4,133,107],[8,59,37,1,60,38],[8,44,20,4,45,21],[12,33,11,4,34,12],[3,145,115,1,146,116],[4,64,40,5,65,41],[11,36,16,5,37,17],[11,36,12,5,37,13],[5,109,87,1,110,88],[5,65,41,5,66,42],[5,54,24,7,55,25],[11,36,12,7,37,13],[5,122,98,1,123,99],[7,73,45,3,74,46],[15,43,19,2,44,20],[3,45,15,13,46,16],[1,135,107,5,136,108],[10,74,46,1,75,47],[1,50,22,15,51,23],[2,42,14,17,43,15],[5,150,120,1,151,121],[9,69,43,4,70,44],[17,50,22,1,51,23],[2,42,14,19,43,15],[3,141,113,4,142,114],[3,70,44,11,71,45],[17,47,21,4,48,22],[9,39,13,16,40,14],[3,135,107,5,136,108],[3,67,41,13,68,42],[15,54,24,5,55,25],[15,43,15,10,44,16],[4,144,116,4,145,117],[17,68,42],[17,50,22,6,51,23],[19,46,16,6,47,17],[2,139,111,7,140,112],[17,74,46],[7,54,24,16,55,25],[34,37,13],[4,151,121,5,152,122],[4,75,47,14,76,48],[11,54,24,14,55,25],[16,45,15,14,46,16],[6,147,117,4,148,118],[6,73,45,14,74,46],[11,54,24,16,55,25],[30,46,16,2,47,17],[8,132,106,4,133,107],[8,75,47,13,76,48],[7,54,24,22,55,25],[22,45,15,13,46,16],[10,142,114,2,143,115],[19,74,46,4,75,47],[28,50,22,6,51,23],[33,46,16,4,47,17],[8,152,122,4,153,123],[22,73,45,3,74,46],[8,53,23,26,54,24],[12,45,15,28,46,16],[3,147,117,10,148,118],[3,73,45,23,74,46],[4,54,24,31,55,25],[11,45,15,31,46,16],[7,146,116,7,147,117],[21,73,45,7,74,46],[1,53,23,37,54,24],[19,45,15,26,46,16],[5,145,115,10,146,116],[19,75,47,10,76,48],[15,54,24,25,55,25],[23,45,15,25,46,16],[13,145,115,3,146,116],[2,74,46,29,75,47],[42,54,24,1,55,25],[23,45,15,28,46,16],[17,145,115],[10,74,46,23,75,47],[10,54,24,35,55,25],[19,45,15,35,46,16],[17,145,115,1,146,116],[14,74,46,21,75,47],[29,54,24,19,55,25],[11,45,15,46,46,16],[13,145,115,6,146,116],[14,74,46,23,75,47],[44,54,24,7,55,25],[59,46,16,1,47,17],[12,151,121,7,152,122],[12,75,47,26,76,48],[39,54,24,14,55,25],[22,45,15,41,46,16],[6,151,121,14,152,122],[6,75,47,34,76,48],[46,54,24,10,55,25],[2,45,15,64,46,16],[17,152,122,4,153,123],[29,74,46,14,75,47],[49,54,24,10,55,25],[24,45,15,46,46,16],[4,152,122,18,153,123],[13,74,46,32,75,47],[48,54,24,14,55,25],[42,45,15,32,46,16],[20,147,117,4,148,118],[40,75,47,7,76,48],[43,54,24,22,55,25],[10,45,15,67,46,16],[19,148,118,6,149,119],[18,75,47,31,76,48],[34,54,24,34,55,25],[20,45,15,61,46,16]],r=function(t,r){var e={};return e.totalCount=t,e.dataCount=r,e},e={};return e.getRSBlocks=function(e,n){var o=function(r,e){switch(e){case g.L:return t[4*(r-1)+0];case g.M:return t[4*(r-1)+1];case g.Q:return t[4*(r-1)+2];case g.H:return t[4*(r-1)+3];default:return}}(e,n);if(void 0===o)throw"bad rs block @ typeNumber:"+e+"/errorCorrectionLevel:"+n;for(var i=o.length/3,a=[],u=0;u<i;u+=1)for(var f=o[3*u+0],c=o[3*u+1],l=o[3*u+2],h=0;h<f;h+=1)a.push(r(c,l));return a},e}(),b=function(){var t=[],r=0,e={getBuffer:function(){return t},getAt:function(r){var e=Math.floor(r/8);return 1==(t[e]>>>7-r%8&1)},put:function(t,r){for(var n=0;n<r;n+=1)e.putBit(1==(t>>>r-n-1&1))},getLengthInBits:function(){return r},putBit:function(e){var n=Math.floor(r/8);t.length<=n&&t.push(0),e&&(t[n]|=128>>>r%8),r+=1}};return e},M=function(t){var r=a,e=t,n={getMode:function(){return r},getLength:function(t){return e.length},write:function(t){for(var r=e,n=0;n+2<r.length;)t.put(o(r.substring(n,n+3)),10),n+=3;n<r.length&&(r.length-n==1?t.put(o(r.substring(n,n+1)),4):r.length-n==2&&t.put(o(r.substring(n,n+2)),7))}},o=function(t){for(var r=0,e=0;e<t.length;e+=1)r=10*r+i(t.charAt(e));return r},i=function(t){if("0"<=t&&t<="9")return t.charCodeAt(0)-"0".charCodeAt(0);throw"illegal char :"+t};return n},x=function(t){var r=u,e=t,n={getMode:function(){return r},getLength:function(t){return e.length},write:function(t){for(var r=e,n=0;n+1<r.length;)t.put(45*o(r.charAt(n))+o(r.charAt(n+1)),11),n+=2;n<r.length&&t.put(o(r.charAt(n)),6)}},o=function(t){if("0"<=t&&t<="9")return t.charCodeAt(0)-"0".charCodeAt(0);if("A"<=t&&t<="Z")return t.charCodeAt(0)-"A".charCodeAt(0)+10;switch(t){case" ":return 36;case"$":return 37;case"%":return 38;case"*":return 39;case"+":return 40;case"-":return 41;case".":return 42;case"/":return 43;case":":return 44;default:throw"illegal char :"+t}};return n},m=function(r){var e=f,n=t.stringToBytes(r),o={getMode:function(){return e},getLength:function(t){return n.length},write:function(t){for(var r=0;r<n.length;r+=1)t.put(n[r],8)}};return o},L=function(r){var e=c,n=t.stringToBytesFuncs.SJIS;if(!n)throw"sjis not supported.";!function(){var t=n("友");if(2!=t.length||38726!=(t[0]<<8|t[1]))throw"sjis not supported."}();var o=n(r),i={getMode:function(){return e},getLength:function(t){return~~(o.length/2)},write:function(t){for(var r=o,e=0;e+1<r.length;){var n=(255&r[e])<<8|255&r[e+1];if(33088<=n&&n<=40956)n-=33088;else{if(!(57408<=n&&n<=60351))throw"illegal char at "+(e+1)+"/"+n;n-=49472}n=192*(n>>>8&255)+(255&n),t.put(n,13),e+=2}if(e<r.length)throw"illegal char at "+(e+1)}};return i},D=function(){var t=[],r={writeByte:function(r){t.push(255&r)},writeShort:function(t){r.writeByte(t),r.writeByte(t>>>8)},writeBytes:function(t,e,n){e=e||0,n=n||t.length;for(var o=0;o<n;o+=1)r.writeByte(t[o+e])},writeString:function(t){for(var e=0;e<t.length;e+=1)r.writeByte(t.charCodeAt(e))},toByteArray:function(){return t},toString:function(){var r="";r+="[";for(var e=0;e<t.length;e+=1)e>0&&(r+=","),r+=t[e];return r+="]"}};return r},S=function(t){var r=t,e=0,n=0,o=0,i={read:function(){for(;o<8;){if(e>=r.length){if(0==o)return-1;throw"unexpected end of file./"+o}var t=r.charAt(e);if(e+=1,"="==t)return o=0,-1;t.match(/^\s$/)||(n=n<<6|a(t.charCodeAt(0)),o+=6)}var i=n>>>o-8&255;return o-=8,i}},a=function(t){if(65<=t&&t<=90)return t-65;if(97<=t&&t<=122)return t-97+26;if(48<=t&&t<=57)return t-48+52;if(43==t)return 62;if(47==t)return 63;throw"c:"+t};return i},I=function(t,r,e){for(var n=function(t,r){var e=t,n=r,o=new Array(t*r),i={setPixel:function(t,r,n){o[r*e+t]=n},write:function(t){t.writeString("GIF87a"),t.writeShort(e),t.writeShort(n),t.writeByte(128),t.writeByte(0),t.writeByte(0),t.writeByte(0),t.writeByte(0),t.writeByte(0),t.writeByte(255),t.writeByte(255),t.writeByte(255),t.writeString(","),t.writeShort(0),t.writeShort(0),t.writeShort(e),t.writeShort(n),t.writeByte(0);var r=a(2);t.writeByte(2);for(var o=0;r.length-o>255;)t.writeByte(255),t.writeBytes(r,o,255),o+=255;t.writeByte(r.length-o),t.writeBytes(r,o,r.length-o),t.writeByte(0),t.writeString(";")}},a=function(t){for(var r=1<<t,e=1+(1<<t),n=t+1,i=u(),a=0;a<r;a+=1)i.add(String.fromCharCode(a));i.add(String.fromCharCode(r)),i.add(String.fromCharCode(e));var f,c,g,l=D(),h=(f=l,c=0,g=0,{write:function(t,r){if(t>>>r!=0)throw"length over";for(;c+r>=8;)f.writeByte(255&(t<<c|g)),r-=8-c,t>>>=8-c,g=0,c=0;g|=t<<c,c+=r},flush:function(){c>0&&f.writeByte(g)}});h.write(r,n);var s=0,v=String.fromCharCode(o[s]);for(s+=1;s<o.length;){var d=String.fromCharCode(o[s]);s+=1,i.contains(v+d)?v+=d:(h.write(i.indexOf(v),n),i.size()<4095&&(i.size()==1<<n&&(n+=1),i.add(v+d)),v=d)}return h.write(i.indexOf(v),n),h.write(e,n),h.flush(),l.toByteArray()},u=function(){var t={},r=0,e={add:function(n){if(e.contains(n))throw"dup key:"+n;t[n]=r,r+=1},size:function(){return r},indexOf:function(r){return t[r]},contains:function(r){return void 0!==t[r]}};return e};return i}(t,r),o=0;o<r;o+=1)for(var i=0;i<t;i+=1)n.setPixel(i,o,e(i,o));var a=D();n.write(a);for(var u=function(){var t=0,r=0,e=0,n="",o={},i=function(t){n+=String.fromCharCode(a(63&t))},a=function(t){if(t<0);else{if(t<26)return 65+t;if(t<52)return t-26+97;if(t<62)return t-52+48;if(62==t)return 43;if(63==t)return 47}throw"n:"+t};return o.writeByte=function(n){for(t=t<<8|255&n,r+=8,e+=1;r>=6;)i(t>>>r-6),r-=6},o.flush=function(){if(r>0&&(i(t<<6-r),t=0,r=0),e%3!=0)for(var o=3-e%3,a=0;a<o;a+=1)n+="="},o.toString=function(){return n},o}(),f=a.toByteArray(),c=0;c<f.length;c+=1)u.writeByte(f[c]);return u.flush(),"data:image/gif;base64,"+u};return t}();qrcode.stringToBytesFuncs["UTF-8"]=function(t){return function(t){for(var r=[],e=0;e<t.length;e++){var n=t.charCodeAt(e);n<128?r.push(n):n<2048?r.push(192|n>>6,128|63&n):n<55296||n>=57344?r.push(224|n>>12,128|n>>6&63,128|63&n):(e++,n=65536+((1023&n)<<10|1023&t.charCodeAt(e)),r.push(240|n>>18,128|n>>12&63,128|n>>6&63,128|63&n))}return r}(t)};
    return qrcode;
  })();

  const MARK = 'btn-profil-erzap';
  const CARD_ID = 'erzap-id-card';

  const ICON =
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" ' +
    'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
    '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8"/></svg>';

  // ---------- Style ----------
  const style = document.createElement('style');
  style.textContent = `
    #${CARD_ID}{position:fixed;z-index:99999;width:300px;background:#fff;border-radius:12px;
      box-shadow:0 10px 30px rgba(0,0,0,.28);font-family:Arial,Helvetica,sans-serif;color:#222;
      overflow:hidden;border:1px solid #d9dee5}
    #${CARD_ID} .ic-head{background:linear-gradient(135deg,#1d6fb8,#2c9cdb);color:#fff;padding:8px 12px;
      display:flex;justify-content:space-between;align-items:center;font-size:11px;letter-spacing:1px;font-weight:bold}
    #${CARD_ID} .ic-close{cursor:pointer;font-size:18px;line-height:1;opacity:.85;background:none;border:0;color:#fff;padding:0}
    #${CARD_ID} .ic-close:hover{opacity:1}
    #${CARD_ID} .ic-main{display:flex;gap:12px;padding:12px;align-items:center}
    #${CARD_ID} .ic-photo{flex:0 0 92px;width:92px;height:92px;border-radius:8px;background:#fff;color:#1d6fb8;
      display:flex;align-items:center;justify-content:center;font-size:22px;font-weight:bold;border:2px solid #cfe2f3;overflow:hidden}
    #${CARD_ID} .ic-photo img{width:88px;height:88px;display:block;image-rendering:pixelated}
    #${CARD_ID} .ic-name{font-size:15px;font-weight:bold;line-height:1.25;word-break:break-word}
    #${CARD_ID} .ic-kode{font-size:12px;color:#667;margin-top:2px;font-family:monospace;word-break:break-all}
    #${CARD_ID} .ic-tags{margin-top:6px;display:flex;gap:4px;flex-wrap:wrap}
    #${CARD_ID} .ic-tag{font-size:10px;background:#eef3f8;color:#1d6fb8;border-radius:10px;padding:2px 8px;font-weight:bold}
    #${CARD_ID} .ic-stats{display:flex;border-top:1px dashed #cdd5de;border-bottom:1px dashed #cdd5de}
    #${CARD_ID} .ic-stat{flex:1;padding:8px 12px}
    #${CARD_ID} .ic-stat+.ic-stat{border-left:1px dashed #cdd5de}
    #${CARD_ID} .ic-lbl{font-size:10px;color:#889;text-transform:uppercase;letter-spacing:.5px}
    #${CARD_ID} .ic-val{font-size:13px;font-weight:bold;margin-top:1px}
    #${CARD_ID} .ic-rows{padding:8px 12px;font-size:12px}
    #${CARD_ID} .ic-row{display:flex;gap:8px;padding:2px 0}
    #${CARD_ID} .ic-row b{flex:0 0 62px;color:#889;font-weight:normal}
    #${CARD_ID} .ic-row span{flex:1;word-break:break-word}
    #${CARD_ID} .ic-foot{background:#f5f7fa;padding:7px 12px;font-size:10px;color:#889;display:flex;
      justify-content:space-between;align-items:center}
    #${CARD_ID} .ic-foot a{font-size:11px;font-weight:bold;color:#1d6fb8;text-decoration:none}
    #${CARD_ID} .ic-foot a:hover{text-decoration:underline}
  `;
  document.head.appendChild(style);

  // ---------- Ambil data dari baris tabel ----------
  function getData(tr) {
    const table = tr.closest('table');
    const heads = [...table.querySelectorAll('thead tr:first-child th')].map((h) => h.innerText.trim());
    const get = (name) => {
      const i = heads.indexOf(name);
      return i >= 0 && tr.cells[i] ? tr.cells[i].innerText.trim() : '';
    };
    return {
      kode: get('Kode'),
      nama: get('Nama'),
      point: get('Total Point'),
      deposit: get('Total Deposit'),
      kategori: get('Kategori Pelanggan'),
      jenis: get('Jenis Pelanggan'),
      telepon: get('Telepon'),
      hp: get('Handphone'),
      email: get('Email'),
      alamat: get('Alamat'),
      dibuat: get('Dibuat Tanggal'),
      umur: get('Umur Data'),
    };
  }

  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };

  function initials(s) {
    const w = s.replace(/[^A-Za-z0-9 ]/g, ' ').trim().split(/\s+/).filter(Boolean);
    if (!w.length) return '?';
    return (w[0][0] + (w[1] ? w[1][0] : '')).toUpperCase();
  }

  // Cadangan bila QR tidak bisa dibuat: inisial hanya jika nama diawali huruf,
  // selain itu (nama kosong / berupa angka) tampilkan ikon profil.
  function fillFallback(photo, name) {
    if (/^[A-Za-z]/.test(name.trim())) {
      photo.textContent = initials(name);
    } else {
      photo.innerHTML = ICON.replace('width="16" height="16"', 'width="44" height="44"');
    }
  }

  // ---------- Popup ----------
  function closeCard() {
    const c = document.getElementById(CARD_ID);
    if (c) c.remove();
  }

  function openCard(btn, d, detailHref) {
    closeCard();
    const card = el('div');
    card.id = CARD_ID;

    const head = el('div', 'ic-head');
    head.append(el('span', null, 'KARTU PELANGGAN'));
    const x = el('button', 'ic-close', '×');
    x.type = 'button';
    x.title = 'Tutup';
    x.onclick = closeCard;
    head.append(x);

    const main = el('div', 'ic-main');
    const displayName = d.nama || d.kode || '(tanpa nama)';
    const photo = el('div', 'ic-photo');
    const qrText = d.kode; // isi QR = kode pelanggan
    if (qrText) {
      try {
        const qr = qrcode(0, 'M');
        qr.addData(qrText);
        qr.make();
        const img = document.createElement('img');
        img.alt = 'QR ' + qrText;
        img.src = qr.createDataURL(6); // margin (quiet zone) bawaan agar mudah dipindai
        photo.append(img);
      } catch (err) { fillFallback(photo, displayName); }
    } else {
      fillFallback(photo, displayName); // cadangan bila kode kosong
    }
    main.append(photo);
    const info = el('div');
    info.append(el('div', 'ic-name', displayName));
    if (d.kode) info.append(el('div', 'ic-kode', d.kode));
    const tags = el('div', 'ic-tags');
    [d.kategori, d.jenis].filter(Boolean).forEach((t) => tags.append(el('span', 'ic-tag', t)));
    if (tags.children.length) info.append(tags);
    main.append(info);

    const stats = el('div', 'ic-stats');
    [['Total Point', d.point || '0'], ['Total Deposit', d.deposit || 'Rp 0.00']].forEach(([l, v]) => {
      const s = el('div', 'ic-stat');
      s.append(el('div', 'ic-lbl', l), el('div', 'ic-val', v));
      stats.append(s);
    });

    const rows = el('div', 'ic-rows');
    [['Telepon', d.telepon], ['HP', d.hp], ['Email', d.email], ['Alamat', d.alamat]]
      .filter(([, v]) => v)
      .forEach(([l, v]) => {
        const r = el('div', 'ic-row');
        r.append(el('b', null, l), el('span', null, v));
        rows.append(r);
      });
    if (!rows.children.length) rows.append(el('div', null, 'Data kontak belum diisi.'));

    const foot = el('div', 'ic-foot');
    foot.append(el('span', null, d.dibuat ? 'Dibuat ' + d.dibuat.slice(0, 10) : ''));
    const more = el('a', null, 'Lihat detail ›');
    more.href = detailHref;
    foot.append(more);

    card.append(head, main, stats, rows, foot);
    document.body.appendChild(card);

    // Posisi: di sebelah kanan tombol, dijaga tetap di dalam layar
    const b = btn.getBoundingClientRect();
    const w = card.offsetWidth, h = card.offsetHeight;
    let left = b.right + 8;
    if (left + w > window.innerWidth - 8) left = Math.max(8, b.left - w - 8);
    let top = b.top - 10;
    top = Math.min(top, window.innerHeight - h - 8);
    card.style.left = left + 'px';
    card.style.top = Math.max(8, top) + 'px';
  }

  // Klik ikon -> buka kartu; klik di luar / Esc -> tutup
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('.' + MARK);
    if (btn) {
      e.preventDefault();
      const tr = btn.closest('tr');
      if (tr) openCard(btn, getData(tr), btn.dataset.detail);
      return;
    }
    if (!e.target.closest('#' + CARD_ID)) closeCard();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeCard(); });
  window.addEventListener('scroll', closeCard, true);

  // ---------- Tambah ikon di bawah "Lihat" ----------
  function addButtons(root) {
    root.querySelectorAll('td a[href^="/pelanggans/"]').forEach((a) => {
      if (a.textContent.trim() !== 'Lihat') return;
      if (a.parentElement.querySelector('.' + MARK)) return;

      const p = document.createElement('a');
      p.className = MARK;
      p.href = '#';
      p.dataset.detail = a.getAttribute('href');
      p.title = 'Profil';
      p.setAttribute('aria-label', 'Profil pelanggan');
      p.style.cssText = 'display:block;margin-top:4px;text-align:center;color:#337ab7;line-height:1;';
      p.innerHTML = ICON;
      a.insertAdjacentElement('afterend', p);
    });
  }

  // Kolom ke-7 (indeks 6): angka murni diberi pemisah ribuan (1234 -> 1,234).
  // Aman dijalankan berulang: teks yang sudah berformat tidak cocok lagi.
  function formatAngka(root) {
    root.querySelectorAll('tr.odd, tr.even').forEach((r) => {
      const c = r.children[6];
      if (!c) return;
      const t = c.textContent.trim();
      if (/^\d+$/.test(t)) c.textContent = Number(t).toLocaleString('en-US');
    });
  }

  // Tabel yang punya kolom "Poin Awal": angka murni diberi pemisah ribuan.
  function formatPoinAwal() {
    document.querySelectorAll('table').forEach((t) => {
      const heads = [...t.querySelectorAll('th')];
      const idx = heads.findIndex((h) => h.innerText.trim() === 'Poin Awal');
      if (idx < 0) return;
      t.querySelectorAll('tr').forEach((r) => {
        const c = r.children[idx];
        if (!c || c.tagName !== 'TD') return;
        const v = c.textContent.trim();
        if (/^\d+$/.test(v)) c.textContent = Number(v).toLocaleString('en-US');
      });
    });
  }

  // Kolom filter Total Point / Total Deposit: tampil dengan pemisah ribuan,
  // tetapi saat fokus (mengetik) dan saat kirim form nilainya tanpa koma.
  const FILTER_IDS = ['pencarian_total_point', 'pencarian_nilai_deposit'];
  const fmtFilter = (v) => {
    const d = String(v).replace(/,/g, '').trim();
    return /^\d+$/.test(d) ? Number(d).toLocaleString('en-US') : v;
  };
  const rawFilter = (v) => String(v).replace(/,/g, '');

  function formatFilter() {
    FILTER_IDS.forEach((id) => {
      const e = document.getElementById(id);
      if (!e || e.dataset.fmtRibuan) return;
      e.dataset.fmtRibuan = '1';
      e.value = fmtFilter(e.value);
      // Format langsung saat mengetik; posisi kursor dijaga berdasarkan jumlah digit
      e.addEventListener('input', () => {
        const pos = e.selectionStart;
        const before = pos == null ? -1 : e.value.slice(0, pos).replace(/\D/g, '').length;
        const digits = e.value.replace(/\D/g, '');
        const formatted = digits ? Number(digits).toLocaleString('en-US') : '';
        e.value = formatted;
        if (before < 0) return;
        let count = 0, newPos = formatted.length;
        for (let i = 0; i < formatted.length; i++) {
          if (/\d/.test(formatted[i])) count++;
          if (count === before) { newPos = i + 1; break; }
        }
        if (before === 0) newPos = 0;
        try { e.setSelectionRange(newPos, newPos); } catch (err) { /* abaikan */ }
      });
      e.addEventListener('focus', () => { e.value = rawFilter(e.value); });
      e.addEventListener('blur', () => { e.value = fmtFilter(e.value); });
    });
  }

  // Sebelum form dikirim, koma dibuang agar server menerima angka murni
  document.addEventListener('submit', () => {
    FILTER_IDS.forEach((id) => {
      const e = document.getElementById(id);
      if (e) e.value = rawFilter(e.value);
    });
  }, true);

  // ---------- Data Poin (tombol di Kartu Pelanggan + popup riwayat poin) ----------
  // Dibungkus sendiri supaya nama fungsi / CSS (dp-*) tidak bentrok dengan kode kartu profil di atas.
  const pasangTombolDataPoin = (function () {
    /* ---------- CSS ---------- */
    const css = `
  #dp-overlay{position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:99999;display:flex;align-items:center;justify-content:center;padding:8px;box-sizing:border-box}
  #dp-box{background:#fff;border-radius:10px;width:min(1000px,100%);height:min(94vh,900px);display:flex;flex-direction:column;box-shadow:0 10px 40px rgba(0,0,0,.3)}
  #dp-head{display:flex;justify-content:space-between;align-items:center;padding:12px 16px;background:#0d6efd;color:#fff;border-radius:10px 10px 0 0;font-weight:700;font-size:13px}
  #dp-x{cursor:pointer;font-size:22px;line-height:1;padding:0 4px}
  #dp-body{padding:12px 16px;font-size:12px;display:flex;flex-direction:column;overflow:hidden;min-height:0;flex:1}
  #dp-body h4{margin:0 0 6px;font-size:12px;font-weight:700}
  #dp-body>.dp-filter,#dp-body>.dp-info{flex:none}
  #dp-content{display:flex;flex-direction:column;flex:1;min-height:0}
  #dp-content>*{flex:none}
  #dp-content>.dp-scroll.wide{flex:1 1 auto;min-height:160px;overflow-x:hidden;overflow-y:auto;margin-bottom:0}
  .dp-filter{display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end;padding:10px 12px;margin-bottom:12px;background:#f8fafc;border:1px solid #e5e7eb;border-radius:8px}
  .dp-filter label{display:flex;flex-direction:column;gap:3px;font-size:11px;color:#475569;font-weight:600;flex:1 1 130px;min-width:0}
  .dp-filter input,.dp-filter select{height:30px;border:1px solid #cbd5e1;border-radius:6px;padding:0 8px;font-size:12px;background:#fff;width:100%;box-sizing:border-box}
  .dp-seg{display:flex;flex:0 0 auto;border:1px solid #cbd5e1;border-radius:6px;overflow:hidden;background:#fff;height:30px;box-sizing:border-box}
  .dp-seg button{height:28px;border:0;border-right:1px solid #cbd5e1;border-radius:0;background:#fff;padding:0 12px;font-size:12px;cursor:pointer}
  .dp-seg button:last-child{border-right:0}
  .dp-seg button.on{background:#0d6efd;color:#fff;font-weight:600}
  .dp-info{font-size:11px;color:#64748b;margin:-4px 0 10px;display:flex;align-items:center;gap:8px;flex-wrap:wrap}
  .dp-info button{height:22px;padding:0 10px;border:1px solid #cbd5e1;border-radius:6px;background:#fff;font-size:11px;cursor:pointer}
  .dp-info button:hover{background:#f1f5f9}
  .dp-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-bottom:10px}
  .dp-card{border:1px solid #e5e7eb;border-top:3px solid var(--c);border-radius:8px;padding:10px 12px;background:#fff;min-width:0}
  .dp-card .l{font-size:11px;color:#64748b}.dp-card .v{font-size:18px;font-weight:700;color:var(--c);margin-top:2px}.dp-card .s{font-size:11px;color:#64748b;margin-top:2px}
  .dp-card[data-f]{cursor:pointer;transition:box-shadow .15s,transform .15s}
  .dp-card[data-f]:hover{box-shadow:0 2px 10px rgba(0,0,0,.12);transform:translateY(-1px)}
  .dp-card.on{box-shadow:0 0 0 2px var(--c);background:color-mix(in srgb,var(--c) 7%,#fff)}
  .dp-scroll{overflow-x:hidden;margin-bottom:16px;border:1px solid #e5e7eb;border-radius:6px}
  .dp-scroll table{width:100%;border-collapse:collapse;table-layout:auto}
  .dp-scroll.wide table{border-collapse:separate;border-spacing:0}
  #dp-body td{white-space:normal;word-break:break-word}
  #dp-body .dp-scroll.wide td:nth-child(-n+5){white-space:nowrap}
  #dp-body th{padding:6px 8px;background:#f1f5f9;border-bottom:1px solid #cbd5e1;white-space:nowrap;text-align:left}
  #dp-body td{padding:6px 8px;border-bottom:1px solid #e5e7eb}
  #dp-body .r{text-align:right}
  .dp-scroll.wide th{position:sticky;top:0;z-index:1;box-shadow:0 1px 0 #cbd5e1}
  .dp-rh{display:flex;align-items:center;gap:10px;margin:0 0 6px}.dp-rh h4{margin:0}
  .dp-chip{display:inline-flex;align-items:center;gap:6px;background:#e0ecff;color:#0b4fc4;border-radius:999px;padding:2px 10px;font-size:11px;font-weight:600}
  .dp-chip a{cursor:pointer;font-size:14px;line-height:1;color:#0b4fc4}
  @media(max-height:760px){#dp-body{overflow:auto}#dp-content{flex:none}#dp-content>.dp-scroll.wide{flex:none;max-height:60vh}}
  @media(max-width:640px){#dp-body{padding:10px;font-size:11px}.dp-cards{grid-template-columns:repeat(2,1fr);gap:8px}.dp-card{padding:8px 10px}.dp-card .v{font-size:15px}#dp-body th,#dp-body td{padding:5px 6px}.dp-filter label{flex:1 1 45%}.dp-seg{flex:1 1 100%}.dp-seg button{flex:1;padding:0 6px}}`;
    const st = document.createElement('style');
    st.id = 'dp-style';
    st.textContent = css;
    let cssOk = false;
    function pastikanCss() { if (!cssOk) { cssOk = true; document.head.appendChild(st); } }

    /* ---------- helper ---------- */
    const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const fmt = n => (n > 0 ? '+' : n < 0 ? '-' : '') + Math.abs(n).toLocaleString('id-ID');
    const num = s => {
      const v = Math.abs(parseFloat(String(s).replace(/[^\d.]/g, '')) || 0);
      return String(s).includes('-') ? -v : v;
    };
    const iso = s => {
      const m = String(s).match(/(\d{2})-(\d{2})-(\d{4})/);
      return m ? `${m[3]}-${m[2]}-${m[1]}` : '';
    };
    const p2 = n => String(n).padStart(2, '0');
    const ymd = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
    const pal = ['#0d6efd', '#7c3aed', '#d97706', '#0891b2', '#be185d', '#4d7c0f'];

    const RANGES = {
      hari: () => {
        const t = ymd(new Date());
        return [t, t];
      },
      minggu: () => {
        const n = new Date(), dow = (n.getDay() + 6) % 7;
        const a = new Date(n.getFullYear(), n.getMonth(), n.getDate() - dow);
        const b = new Date(a.getFullYear(), a.getMonth(), a.getDate() + 6);
        return [ymd(a), ymd(b)];
      },
      bulan: () => {
        const n = new Date(), Y = n.getFullYear(), M = n.getMonth();
        return [ymd(new Date(Y, M, 1)), ymd(new Date(Y, M + 1, 0))];
      },
      tahun: () => {
        const Y = new Date().getFullYear();
        return [`${Y}-01-01`, `${Y}-12-31`];
      }
    };

    const card = (l, v, c, s, f, act) =>
      `<div class="dp-card${act === f ? ' on' : ''}" data-f="${esc(f)}" style="--c:${c}"><div class="l">${l}</div><div class="v">${v}</div>${s ? `<div class="s">${s}</div>` : ''}</div>`;
    const label = f => f === 'in' ? 'Poin Masuk' : f === 'out' ? 'Poin Keluar' : f.startsWith('j:') ? f.slice(2) : '';

    /* ---------- tampilan isi popup ---------- */
    let lastHistLen = 0;
    function view(rows, act, limit) {
      if (!rows.length) return '<div style="padding:24px;text-align:center;color:#64748b">Tidak ada data pada filter ini.</div>';
      const s = {};
      rows.forEach(r => {
        const k = r[2] || '-';
        const o = s[k] || (s[k] = { c: 0, i: 0, o: 0 });
        const n = num(r[4]);
        o.c++;
        n >= 0 ? o.i += n : o.o += n;
      });
      const keys = Object.keys(s).sort((a, b) => s[b].c - s[a].c);
      let ti = 0, to = 0;
      const srows = keys.map(k => {
        const o = s[k]; ti += o.i; to += o.o;
        return `<tr><td>${esc(k)}</td><td class="r">${o.c}</td><td class="r" style="color:#15803d">${fmt(o.i)}</td><td class="r" style="color:#b91c1c">${fmt(o.o)}</td><td class="r"><b>${fmt(o.i + o.o)}</b></td></tr>`;
      }).join('');
      const net = ti + to;
      const akhir = num(rows[0][5]); // Poin Akhir dari transaksi terbaru pada data yang tampil

      let hist = rows;
      if (act === 'in') hist = rows.filter(r => num(r[4]) > 0);
      else if (act === 'out') hist = rows.filter(r => num(r[4]) < 0);
      else if (act.startsWith('j:')) hist = rows.filter(r => (r[2] || '-') === act.slice(2));
      lastHistLen = hist.length;
      const chip = act === 'all' ? '' : `<span class="dp-chip">${esc(label(act))} · ${hist.length}<a data-clear="1" title="Hapus filter">&times;</a></span>`;

      return `<div class="dp-cards">${card('Total Transaksi', rows.length, '#0d6efd', '', 'all', act)}${card('Poin Masuk', fmt(ti), '#15803d', '', 'in', act)}${card('Poin Keluar', fmt(to), '#b91c1c', '', 'out', act)}<div class="dp-card" style="--c:${akhir < 0 ? '#b91c1c' : '#15803d'}"><div class="l">Poin Akhir</div><div class="v">${akhir.toLocaleString('id-ID')}</div><div class="s">per ${esc(rows[0][0].slice(0, 16))}</div></div></div>` +
        `<div class="dp-cards" style="margin-bottom:16px">${keys.map((k, i) => card(esc(k), s[k].c + ' transaksi', pal[i % pal.length], 'Net ' + fmt(s[k].i + s[k].o), 'j:' + k, act)).join('')}</div>` +
        `<h4>Statistik per Jenis</h4><div class="dp-scroll"><table><thead><tr><th>Jenis</th><th class="r">Transaksi</th><th class="r">Poin Masuk</th><th class="r">Poin Keluar</th><th class="r">Net</th></tr></thead><tbody>${srows}<tr style="background:#f8fafc;font-weight:700"><td>Total</td><td class="r">${rows.length}</td><td class="r" style="color:#15803d">${fmt(ti)}</td><td class="r" style="color:#b91c1c">${fmt(to)}</td><td class="r">${fmt(net)}</td></tr></tbody></table></div>` +
        `<div class="dp-rh"><h4>Riwayat</h4>${chip}</div><div class="dp-scroll wide"><table><thead><tr>${['Dibuat', 'Kode Transaksi', 'Jenis', 'Poin Awal', 'Jumlah', 'Poin Akhir', 'Keterangan', 'Operator'].map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${hist.slice(0, limit).map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}${hist.length > limit ? `<tr><td colspan="8" style="text-align:center;color:#64748b">Menampilkan ${limit} dari ${hist.length} baris — scroll ke bawah untuk menampilkan lebih banyak</td></tr>` : ''}</tbody></table></div>`;
    }

    /* ---------- buka popup ---------- */
    /* respons ERZAP "aktifitas_point" berupa JS: $('#new_tr_tabel_point').before('<tr>..'); -> ambil baris tanpa menjalankan ke halaman */
    function parseRows(js) {
      const htmls = [];
      const stub = new Proxy(function () {}, {
        get: (t, p) => (p === 'before' || p === 'append' || p === 'html') ? (h => { htmls.push(h); return stub; }) : stub,
        apply: () => stub
      });
      try { new Function('$', 'jQuery', js)(stub, stub); } catch (e) { /* abaikan */ }
      const doc = new DOMParser().parseFromString('<table>' + htmls.join('') + '</table>', 'text/html');
      return [...doc.querySelectorAll('tr')].filter(r => r.children.length >= 8)
        .map(r => [...r.children].slice(0, 8).map(c => c.textContent.trim()));
    }
    const PAGE_SIZE = 50;
    const SHOW_STEP = 300; // jumlah baris tabel yang digambar sekaligus (biar ringan untuk data ribuan baris)

    // Jeda antar permintaan ke server: tiap fetch data poin berjarak minimal JEDA_MS dari fetch sebelumnya
    // (permintaan paralel tetap diantre satu per satu).
    const JEDA_MS = 4000;
    let antriJeda = Promise.resolve(), fetchTerakhir = 0;
    function tungguJeda() {
      const p = antriJeda.then(async () => {
        const w = fetchTerakhir + JEDA_MS - Date.now();
        if (w > 0) await new Promise(r => setTimeout(r, w));
        fetchTerakhir = Date.now();
      });
      antriJeda = p.catch(() => {});
      return p;
    }

    async function openDataPoin(idp) {
      pastikanCss();
      document.getElementById('dp-overlay')?.remove();
      const ov = document.createElement('div');
      ov.id = 'dp-overlay';
      ov.innerHTML = '<div id="dp-box"><div id="dp-head"><span>DATA POIN</span><span id="dp-x">&times;</span></div><div id="dp-body">Memuat...</div></div>';
      document.body.appendChild(ov);
      let ditutup = false;
      const close = () => { ditutup = true; ov.remove(); };
      ov.querySelector('#dp-x').onclick = close;
      ov.addEventListener('click', e => { if (e.target === ov) close(); });
      const body = ov.querySelector('#dp-body');

      // Data tidak langsung dimuat: tunggu tombol Scan diklik
      body.innerHTML = '<div style="padding:28px 12px;text-align:center"><p style="margin:0 0 12px;color:#475569">Klik <b>Scan</b> untuk memuat riwayat poin pelanggan ini.</p><button type="button" id="dp-scan" style="height:34px;padding:0 22px;border:0;border-radius:6px;background:#0d6efd;color:#fff;font-size:13px;font-weight:600;cursor:pointer">Scan</button></div>';
      body.querySelector('#dp-scan').addEventListener('click', () => { body.textContent = 'Memuat...'; muat(); });

      async function muat() {
      try {
        await tungguJeda();
        if (ditutup) return;
        const t = await (await fetch('/pelanggans/' + idp, { credentials: 'include' })).text();
        const d = new DOMParser().parseFromString(t, 'text/html');
        let all = [...d.querySelectorAll('#tab_aktifitas_poin tr')].slice(1)
          .filter(r => r.children.length >= 8)
          .map(r => [...r.children].slice(0, 8).map(c => c.textContent.trim()));
        if (!all.length) { body.textContent = 'Belum ada data poin.'; return; }

        // cache per halaman (50 baris/halaman, terbaru di atas) agar bisa melompat ke tanggal tertentu
        const pages = new Map([[1, all.slice()]]);
        let endPage = all.length < PAGE_SIZE ? 1 : null;
        let loading = false, stopAll = false, loadingAll = false;
        let covTok = 0, covering = false, covNote = '';
        const dayOf = r => iso(r[0]);
        const oldestOf = rows => rows.length ? dayOf(rows[rows.length - 1]) : '';
        const rebuild = () => { all = [...pages.keys()].sort((a, b) => a - b).flatMap(k => pages.get(k)); };
        const cursor = () => Math.max(...pages.keys()) + 1;
        const isDone = () => endPage !== null && cursor() > endPage;
        const ops = () => [...new Set(all.map(r => r[7]).filter(Boolean))].sort();
        const opts = () => `<option value="">Semua Operator</option>${ops().map(o => `<option>${esc(o)}</option>`).join('')}`;

        body.innerHTML = `<div class="dp-filter"><label>Periode Dari<input type="date" id="dp-from"></label><label>Periode Sampai<input type="date" id="dp-to"></label><label>Operator<select id="dp-op">${opts()}</select></label><div class="dp-seg" id="dp-seg"><button type="button" data-r="hari">Harian</button><button type="button" data-r="minggu">Mingguan</button><button type="button" data-r="bulan">Bulanan</button><button type="button" data-r="tahun">Tahunan</button><button type="button" data-r="semua">Semua</button></div></div><div class="dp-info" id="dp-info"><span id="dp-info-t"></span><button type="button" id="dp-loadall">Muat semua</button></div><div id="dp-content"></div>`;

        const $ = q => body.querySelector(q);
        let act = 'all';
        let shown = SHOW_STEP;
        const mark = r => $('#dp-seg').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.r === r));
        const covered = f => !!f && all.length > 0 && dayOf(all[all.length - 1]) < f;

        const apply = () => {
          const f = $('#dp-from').value, to = $('#dp-to').value, o = $('#dp-op').value;
          const rows = all.filter(r => {
            const dt = dayOf(r);
            return (!f || dt >= f) && (!to || dt <= to) && (!o || r[7] === o);
          });
          const c = $('#dp-content');
          const sc = c.querySelector('.dp-scroll.wide');
          const top = sc ? sc.scrollTop : 0;
          c.innerHTML = view(rows, act, shown);
          const sc2 = c.querySelector('.dp-scroll.wide');
          if (sc2) sc2.scrollTop = top;
          const status = covering ? ` · ${covNote}...`
            : isDone() ? ' · semua data termuat'
            : loading ? ' · memuat data...'
            : covered(f) ? ' · data periode lengkap'
            : ' · scroll tabel ke bawah untuk memuat lebih banyak';
          $('#dp-info-t').textContent = `Menampilkan ${rows.length} dari ${all.length} transaksi termuat${status}`;
          const btn = $('#dp-loadall');
          btn.style.display = (isDone() && !covering) ? 'none' : '';
          btn.textContent = (covering || loadingAll) ? 'Berhenti' : 'Muat semua';
        };

        const refreshOps = () => { const sel = $('#dp-op'), cur = sel.value; sel.innerHTML = opts(); sel.value = cur; };

        // ambil satu halaman (50 baris) sesuai nomor halaman, sama seperti scroll di tabel poin ERZAP
        const getPage = async n => {
          if (pages.has(n)) return pages.get(n);
          if (endPage !== null && n > endPage) return [];
          await tungguJeda();
          if (ditutup) return pages.get(n) || [];
          if (pages.has(n)) return pages.get(n);
          const tok = document.querySelector('meta[name=csrf-token]')?.content || '';
          const res = await fetch('/pelanggans/aktifitas_point/new', {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8', 'X-Requested-With': 'XMLHttpRequest', 'X-CSRF-Token': tok, 'Accept': 'text/javascript' },
            body: 'idpelanggan=' + encodeURIComponent(idp) + '&page=' + n
          });
          const rows = parseRows(await res.text());
          if (rows.length) pages.set(n, rows);
          if (rows.length < PAGE_SIZE) endPage = rows.length ? n : n - 1;
          rebuild();
          return rows;
        };

        const loadMore = async (render = true) => {
          if (loading || isDone() || covering) return;
          loading = true;
          if (render) apply();
          try { await getPage(cursor()); } catch (e) { endPage = cursor() - 1; }
          loading = false;
          refreshOps();
          if (render) apply();
        };

        // cari halaman pertama yang memuat data <= tanggal "Sampai" (lompat: exponential + binary search)
        const findPage = async (t, myTok) => {
          const le = async n => { const r = await getPage(n); return !r.length || oldestOf(r) <= t; };
          if (await le(1)) return 1;
          let lo = 1, hi = 2;
          while (!(await le(hi))) { if (myTok !== covTok) return null; lo = hi; hi *= 2; }
          while (lo + 1 < hi) {
            if (myTok !== covTok) return null;
            const mid = (lo + hi) >> 1;
            if (await le(mid)) hi = mid; else lo = mid;
          }
          return myTok === covTok ? hi : null;
        };

        // muat halaman sampai ketemu data tanggal "Dari"
        const ensureCoverage = async () => {
          const f = $('#dp-from').value, t = $('#dp-to').value;
          const myTok = ++covTok;
          covering = false; covNote = '';
          if (!f && !t) { apply(); fill(); return; }
          covering = true; covNote = t ? `melompat ke data ${t.split('-').reverse().join('-')}` : 'memuat data'; apply();
          let lastRender = Date.now();
          try {
            let p = t ? await findPage(t, myTok) : 1;
            while (p !== null && myTok === covTok) {
              const size = f ? 4 : 1; // ambil beberapa halaman sekaligus agar lebih cepat
              const batch = Array.from({ length: size }, (_, i) => p + i);
              const got = await Promise.all(batch.map(n => getPage(n).catch(() => [])));
              covNote = `memuat halaman ${p}${size > 1 ? '-' + (p + size - 1) : ''}${f ? ' sampai ' + f.split('-').reverse().join('-') : ''}`;
              if (Date.now() - lastRender > 1200) { refreshOps(); apply(); lastRender = Date.now(); }
              const stop = got.some(rows => !rows.length || !f || oldestOf(rows) < f || rows.length < PAGE_SIZE);
              if (stop) break;
              p += size;
            }
          } catch (e) { /* berhenti */ }
          if (myTok === covTok) { covering = false; covNote = ''; refreshOps(); apply(); fill(); }
        };

        // jika tabel belum bisa di-scroll, muat lagi (maks 10 halaman per pemicu)
        const fill = async () => {
          const f = $('#dp-from').value;
          for (let i = 0; i < 10 && !isDone() && !loading && !covering; i++) {
            const sc = $('#dp-content .dp-scroll.wide');
            if (sc && sc.scrollHeight > sc.clientHeight + 20) return;
            if (covered(f)) return;
            await loadMore();
          }
        };

        const preset = r => {
          if (r === 'semua') { $('#dp-from').value = ''; $('#dp-to').value = ''; }
          else { const [a, b] = RANGES[r](); $('#dp-from').value = a; $('#dp-to').value = b; }
          mark(r); act = 'all'; shown = SHOW_STEP; apply(); ensureCoverage();
        };

        ['#dp-from', '#dp-to'].forEach(q => $(q).addEventListener('input', () => { mark(''); act = 'all'; shown = SHOW_STEP; apply(); ensureCoverage(); }));
        $('#dp-op').addEventListener('input', () => { act = 'all'; shown = SHOW_STEP; apply(); fill(); });
        $('#dp-seg').addEventListener('click', e => { const b = e.target.closest('button'); if (b) preset(b.dataset.r); });
        $('#dp-content').addEventListener('click', e => {
          if (e.target.closest('[data-clear]')) { act = 'all'; shown = SHOW_STEP; apply(); return; }
          const c = e.target.closest('.dp-card[data-f]');
          if (!c) return;
          const f = c.dataset.f;
          act = (act === f || f === 'all') ? 'all' : f;
          shown = SHOW_STEP;
          apply();
        });

        // scroll ke bawah pada tabel Riwayat -> ambil data lagi (kecuali periode sudah lengkap)
        $('#dp-content').addEventListener('scroll', e => {
          const t = e.target;
          if (!(t.classList && t.classList.contains('wide'))) return;
          if (t.scrollTop + t.clientHeight < t.scrollHeight - 80) return;
          if (shown < lastHistLen) { shown += SHOW_STEP; apply(); return; } // tampilkan baris yang sudah termuat
          if (covered($('#dp-from').value)) return;
          loadMore();
        }, true);

        // muat semua halaman / berhenti
        $('#dp-loadall').addEventListener('click', async () => {
          if (covering) { covTok++; covering = false; apply(); return; }
          if (loadingAll) { stopAll = true; return; }
          loadingAll = true; stopAll = false; apply();
          let n = 0;
          while (!isDone() && !stopAll) { await loadMore(false); if (++n % 5 === 0) { refreshOps(); apply(); } }
          loadingAll = false; refreshOps(); apply();
        });

        preset('bulan'); // default: bulan berjalan
      } catch (e) {
        body.textContent = 'Gagal memuat data poin.';
      }
      }
    }

    /* ---------- tombol di Kartu Pelanggan ---------- */
    function pasangTombolDataPoin() {
      const foot = document.querySelector('.ic-foot');
      if (!foot || foot.querySelector('.btn-data-poin')) return;
      const link = foot.querySelector('a');
      if (!link) return;
      const idp = link.getAttribute('href').split('/').pop();

      const b = document.createElement('a');
      b.className = 'btn-data-poin';
      b.style.cssText = 'display:inline-flex;align-items:center;padding:2px 8px;border-radius:4px;background:#0d6efd;color:#fff;font-weight:600;font-size:11px;cursor:pointer;text-decoration:none';
      b.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="margin-right:4px"><circle cx="12" cy="12" r="9"/><path d="M12 7v10M9.5 9.5h4a1.5 1.5 0 0 1 0 3h-3a1.5 1.5 0 0 0 0 3h4"/></svg>Data Poin';

      const wrap = document.createElement('span');
      wrap.style.cssText = 'display:inline-flex;align-items:center;gap:10px';
      foot.append(wrap);
      wrap.append(b, link); // Data Poin di kiri, Lihat detail di kanan

      b.addEventListener('click', e => {
        e.preventDefault();
        e.stopPropagation();
        openDataPoin(idp);
      });
    }
    return pasangTombolDataPoin;
  })();

  // Pasang fitur sesuai akses. Nama kasir bisa dimuat belakangan: selama belum terbaca (null) dicoba lagi (maks. 30 detik).
  let tunggu = null, t0 = Date.now();
  function jalankan() {
    const kartu = cekAkses('profilKartu'), poin = cekAkses('dataPoin');
    if (kartu === true) { try { addButtons(document); } catch (e) { console.error('[pelanggan.js] kartu profil:', e); } }
    if (poin === true) { try { pasangTombolDataPoin(); } catch (e) { console.error('[pelanggan.js] data poin:', e); } }
    if ((kartu === null || poin === null) && !tunggu && Date.now() - t0 < 30000) {
      tunggu = setTimeout(() => { tunggu = null; jalankan(); }, 300);
    }
  }

  jalankan();
  formatAngka(document);
  formatPoinAwal();
  formatFilter();

  // Tabel (DataTables) digambar ulang saat ganti halaman / sort / cari
  let timer = null;
  new MutationObserver(() => {
    clearTimeout(timer);
    timer = setTimeout(() => { jalankan(); formatAngka(document); formatPoinAwal(); formatFilter(); }, 100);
  }).observe(document.body, { childList: true, subtree: true });
})();
