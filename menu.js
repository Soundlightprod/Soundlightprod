/* Menu : ouverture au clic/tactile, fermeture au clic extérieur et à Échap */
(function(){
  var subs=document.querySelectorAll('header nav li.has-sub');
  if(!subs.length)return;
  var mobile=function(){return window.matchMedia('(max-width:960px)').matches};
  function closeAll(except){subs.forEach(function(li){if(li!==except){li.classList.remove('open');var t=li.querySelector(':scope>a,:scope>button');if(t)t.setAttribute('aria-expanded','false')}})}
  subs.forEach(function(li){
    var t=li.querySelector(':scope>a,:scope>button');
    t.setAttribute('aria-haspopup','true');t.setAttribute('aria-expanded','false');
    t.addEventListener('click',function(e){
      var isBtn=t.tagName==='BUTTON';
      if(mobile()||isBtn){
        if(!li.classList.contains('open')||isBtn||mobile()){
          e.preventDefault();
          var o=!li.classList.contains('open');
          closeAll(li);li.classList.toggle('open',o);t.setAttribute('aria-expanded',o);
        }
      }
    });
  });
  document.addEventListener('click',function(e){if(!e.target.closest('header nav'))closeAll()});
  document.addEventListener('keydown',function(e){if(e.key==='Escape')closeAll()});
})();
