
(function(){
  var KEY='859ea54b97d248eb8dcfc4ee4e749273';
  var PHONE='+12064465994';
  var sel={from:null,to:null};
  function deb(fn,ms){var t;return function(){var a=arguments;clearTimeout(t);t=setTimeout(function(){fn.apply(null,a)},ms)}}
  function wire(slot){
    var inp=document.getElementById('qc-'+slot),drop=document.getElementById('qc-drop-'+slot);
    if(!inp)return;
    var run=deb(function(){
      var q=inp.value.trim();sel[slot]=null;
      if(q.length<3){drop.hidden=true;return}
      fetch('https://api.geoapify.com/v1/geocode/autocomplete?text='+encodeURIComponent(q)+'&filter=countrycode:us&bias=proximity:-122.3321,47.6062&limit=5&apiKey='+KEY)
        .then(function(r){return r.json()})
        .then(function(d){
          drop.innerHTML='';
          var fs=(d&&d.features)||[];
          fs.forEach(function(f){
            var div=document.createElement('div');div.className='qc-opt';div.textContent=f.properties.formatted;
            div.addEventListener('mousedown',function(e){e.preventDefault();inp.value=f.properties.formatted;sel[slot]={lat:f.properties.lat,lon:f.properties.lon};drop.hidden=true;});
            drop.appendChild(div);
          });
          drop.hidden=!fs.length;
        }).catch(function(){drop.hidden=true});
    },300);
    inp.addEventListener('input',run);
    inp.addEventListener('blur',function(){setTimeout(function(){drop.hidden=true},250)});
  }
  wire('from');wire('to');
  function geocode(q){
    return fetch('https://api.geoapify.com/v1/geocode/search?text='+encodeURIComponent(q)+'&filter=countrycode:us&bias=proximity:-122.3321,47.6062&limit=1&apiKey='+KEY)
      .then(function(r){return r.json()})
      .then(function(d){var f=d&&d.features&&d.features[0];if(!f)throw new Error('no match');return{lat:f.properties.lat,lon:f.properties.lon}});
  }
  var btn=document.getElementById('qc-go'),res=document.getElementById('qc-result');
  if(btn)btn.addEventListener('click',function(){
    var fromTxt=document.getElementById('qc-from').value.trim();
    var toTxt=document.getElementById('qc-to').value.trim();
    if(!fromTxt||!toTxt){res.hidden=false;res.innerHTML='<p class="msg qc-err">Enter both addresses and we\'ll do the math.</p>';return}
    btn.disabled=true;btn.textContent='Calculating…';
    Promise.all([sel.from?Promise.resolve(sel.from):geocode(fromTxt), sel.to?Promise.resolve(sel.to):geocode(toTxt)])
      .then(function(pts){
        return fetch('https://api.geoapify.com/v1/routing?waypoints='+pts[0].lat+','+pts[0].lon+'|'+pts[1].lat+','+pts[1].lon+'&mode=drive&apiKey='+KEY).then(function(r){return r.json()});
      })
      .then(function(d){
        var m=d&&d.features&&d.features[0]&&d.features[0].properties.distance;
        if(!m)throw new Error('no route');
        var miles=m/1609.344, short=miles<1, mi=Math.max(1,Math.ceil(miles)), price=short?139:139+7*mi;
        var smsBody='Hi Andy\'s Towing — instant quote request.\nFrom: '+fromTxt+'\nTo: '+toTxt+'\n~'+mi+' loaded miles'+(miles>30?' (long run)':' — website quote $'+price)+'. Is the truck available?';
        var smsHref='sms:'+PHONE+'?&body='+encodeURIComponent(smsBody);
        res.hidden=false;
        if(miles<=30){
          res.innerHTML='<div class="brk">'+(short?'UNDER 1 MILE — FLAT $139':'$139 HOOK-UP + '+mi+' LOADED MI × $7')+'</div>'+
            '<div class="big">$'+price+'</div>'+
            '<p class="msg">That\'s the price — no storage fees, no after-hours surcharge. We\'ll match any written quote.</p>'+
            '<a class="btn btn-phone" href="'+smsHref+'">Text us this quote →</a>';
        }else{
          res.innerHTML='<div class="brk">'+mi+' LOADED MILES — LONG-RUN TERRITORY</div>'+
            '<div class="big">Under $'+price+'</div>'+
            '<p class="msg">Past 30 loaded miles, heavy long-run discounts kick in — you\'ll pay less than the standard rate shown. Text us the run and we\'ll quote your exact price in minutes.</p>'+
            '<a class="btn btn-phone" href="'+smsHref+'">Text us for the discounted rate →</a>';
        }
      })
      .catch(function(){
        res.hidden=false;
        res.innerHTML='<p class="msg qc-err">Couldn\'t calculate that route — no worries. Text us both addresses at <a href="sms:'+PHONE+'" style="color:var(--yellow)">(206) 446-5994</a> and we\'ll quote you in minutes.</p>';
      })
      .then(function(){btn.disabled=false;btn.textContent='Get my quote'});
  });
})();
