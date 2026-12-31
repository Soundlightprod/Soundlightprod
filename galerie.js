/* SLP — galerie : filtres par univers et visionneuse vidéo + photos */
(function(){
  var d=document,data=d.getElementById('g-data');if(!data)return;
  var D=JSON.parse(data.textContent),T=D.t,A=D.a,PLAY='<span class="g-play" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M7 4.5v15l12.5-7.5z"/></svg></span>';
  var off=function(){try{return !!(localStorage.getItem('slp_admin_token')||localStorage.getItem('slp_notrack'))}catch(e){return false}};
  var sid=function(){try{var s=sessionStorage.getItem('slp_visit_sid');if(!s){s=Date.now().toString(36)+Math.random().toString(36).slice(2);sessionStorage.setItem('slp_visit_sid',s)}return s}catch(e){return null}};
  var post=function(u,o){if(off())return;o.session_id=sid();try{fetch(u,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(o),keepalive:true}).catch(function(){})}catch(e){}};
  /* filtres */
  var bs=[].slice.call(d.querySelectorAll('.g-bar button')),bar=d.querySelector('.g-bar'),main=d.querySelector('.g-main'),hd=d.querySelector('header');
  var top=function(){d.documentElement.style.setProperty('--g-top',(hd?hd.offsetHeight:0)+'px')};top();addEventListener('load',top);addEventListener('resize',top);if(hd&&'ResizeObserver' in window)new ResizeObserver(top).observe(hd);
  bs.forEach(function(b){b.addEventListener('click',function(){
    var k=b.getAttribute('data-f');bs.forEach(function(x){x.setAttribute('aria-pressed',x===b?'true':'false')});
    [].forEach.call(d.querySelectorAll('.g-sec'),function(s){var n=0;
      [].forEach.call(s.querySelectorAll('.g-item'),function(i){var ok=k==='all'||(k==='x'?i.hasAttribute('data-x'):s.getAttribute('data-g')===k);i.hidden=!ok;if(ok)n++});s.hidden=!n});
    b.scrollIntoView({block:'nearest',inline:'center'});
    var y=main.getBoundingClientRect().top+scrollY-(hd?hd.offsetHeight:0)-bar.offsetHeight;if(scrollY>y)scrollTo(0,y);
  })});
  if('IntersectionObserver' in window){var io=new IntersectionObserver(function(e){if(e[0].isIntersecting){post('/api/contact-event',{action:'photos',page:'galerie'});io.disconnect()}},{threshold:.02});io.observe(main)}
  /* visionneuse */
  var v=d.getElementById('gv'),view=v.querySelector('.gv-view'),strip=v.querySelector('.gv-strip'),nm=v.querySelector('strong'),pos=v.querySelector('.gv-pos'),lk=v.querySelector('.gv-link'),cur=null,L=[],i=0,from=null,x0=null,seen={};
  function show(n){
    i=(n+L.length)%L.length;var m=L[i];view.textContent='';
    if(m.v){
      var w=d.createElement('div');w.className='gv-vid';var f=d.createElement('iframe');
      f.title=cur.n;f.allow='autoplay; encrypted-media; fullscreen; picture-in-picture';f.allowFullscreen=true;
      f.src='https://www.youtube-nocookie.com/embed/'+m.v+'?autoplay=1&rel=0&playsinline=1&cc_load_policy=0&enablejsapi=1&origin='+encodeURIComponent(location.origin);
      w.appendChild(f);view.appendChild(w);
      if(!seen[m.v]){seen[m.v]=1;post('/api/track-video',{video_id:m.v,event:'play',page:location.pathname.replace(/^\/+|\.html$/g,'')||'galerie',ref:d.referrer})}
    }else{
      var g=new Image();g.alt=cur.n+' – '+T.photo+' '+(i+1);g.src=m.p[1];view.appendChild(g);
      [i+1,i-1].forEach(function(j){var q=L[(j+L.length)%L.length];if(q&&q.p)(new Image()).src=q.p[1]});
    }
    pos.textContent=(i+1)+' / '+L.length;
    [].forEach.call(strip.children,function(b,j){b.setAttribute('aria-current',j===i?'true':'false');if(j===i)strip.scrollLeft=b.offsetLeft-strip.clientWidth/2+b.offsetWidth/2});
  }
  function open(k,btn){
    cur=A[k];from=btn;L=cur.v.map(function(x){return{v:x}}).concat(cur.p.map(function(x){return{p:x}}));
    nm.textContent=cur.n;lk.href=cur.u;strip.textContent='';
    L.forEach(function(m,j){var b=d.createElement('button');b.type='button';b.setAttribute('aria-label',(m.v?T.video:T.photo)+' '+(j+1));
      var g=new Image();g.alt='';g.loading='lazy';g.src=m.v?'https://i.ytimg.com/vi/'+m.v+'/mqdefault.jpg':m.p[0];b.appendChild(g);if(m.v)b.insertAdjacentHTML('beforeend',PLAY);
      b.addEventListener('click',function(){show(j)});strip.appendChild(b)});
    strip.style.display=L.length>1?'':'none';[].forEach.call(v.querySelectorAll('.gv-nav'),function(b){b.style.visibility=L.length>1?'':'hidden'});
    v.hidden=false;d.documentElement.classList.add('gv-open');post('/api/contact-event',{action:'photos',page:'galerie:'+k});show(0);v.querySelector('.gv-x').focus();
  }
  function close(){v.hidden=true;view.textContent='';d.documentElement.classList.remove('gv-open');if(from)from.focus()}
  [].forEach.call(d.querySelectorAll('.g-card'),function(b){b.addEventListener('click',function(){open(b.getAttribute('data-a'),b)})});
  v.querySelector('.gv-x').addEventListener('click',close);v.querySelector('.gv-prev').addEventListener('click',function(){show(i-1)});v.querySelector('.gv-next').addEventListener('click',function(){show(i+1)});
  d.addEventListener('keydown',function(e){if(v.hidden)return;
    if(e.key==='Escape')close();else if(e.key==='ArrowLeft')show(i-1);else if(e.key==='ArrowRight')show(i+1);
    else if(e.key==='Tab'){var f=[].filter.call(v.querySelectorAll('button,a'),function(x){return x.offsetParent}),a=f[0],z=f[f.length-1];if(e.shiftKey&&d.activeElement===a){e.preventDefault();z.focus()}else if(!e.shiftKey&&d.activeElement===z){e.preventDefault();a.focus()}}});
  view.addEventListener('touchstart',function(e){x0=e.touches[0].clientX},{passive:true});
  view.addEventListener('touchend',function(e){if(x0==null)return;var dx=e.changedTouches[0].clientX-x0;x0=null;if(Math.abs(dx)>50&&L.length>1)show(i+(dx<0?1:-1))});
})();
