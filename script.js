// script.js
// All interactive behavior: password gating, countdown, card animations, galleries, lightbox, and music.

/* -------------------- Configuration -------------------- */
const MAIN_PASSWORD = 'CHANGE_ME'; // Replace before local use; client-side checks are not secure.
const PRIVATE_PASSWORD = 'CHANGE_ME'; // Replace before local use; client-side checks are not secure.
const PUBLIC_COUNT = 10; // number of placeholders in /images/public/
const PRIVATE_COUNT = 6; // number of placeholders in /images/private/

/* -------------------- Helpers -------------------- */
function $(sel){return document.querySelector(sel)}
function $all(sel){return Array.from(document.querySelectorAll(sel))}

/* Replace broken images with a gentle SVG placeholder (so missing files still look nice) */
function placeholderDataURI(label){
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='1200' height='800'><defs><linearGradient id='g' x1='0' x2='1' y1='0' y2='1'><stop offset='0' stop-color='#ffd1dc'/><stop offset='1' stop-color='#e6c8ff'/></linearGradient></defs><rect width='100%' height='100%' fill='url(#g)'/><text x='50%' y='50%' dominant-baseline='middle' text-anchor='middle' font-family='Segoe UI, Roboto, Arial' font-size='48' fill='#7a4a6a' opacity='0.9'>${label}</text></svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

/* -------------------- Password Gate -------------------- */
const gate = $('#password-gate');
const site = $('#site');
const mainPassInput = $('#main-pass');
const mainPassBtn = $('#main-pass-btn');
const mainPassError = $('#main-pass-error');

function showGateError(msg){
  mainPassError.textContent = msg || 'Wrong password — try again';
  mainPassError.classList.add('show');
  setTimeout(()=>mainPassError.classList.remove('show'), 2000);
}

function unlockSite(){
  // fade out gate and reveal site
  gate.style.transition = 'opacity .8s ease';
  gate.style.opacity = '0';
  setTimeout(()=>{ gate.remove(); site.classList.remove('hidden'); site.style.opacity = 0; site.style.transition = 'opacity 1s ease'; setTimeout(()=>site.style.opacity=1,20)},800);
}

mainPassBtn.addEventListener('click', ()=>{
  const v = mainPassInput.value.trim();
  if(v === MAIN_PASSWORD){
    unlockSite();
  } else {
    showGateError('Password incorrect');
    mainPassInput.value = '';
    mainPassInput.focus();
  }
});

mainPassInput.addEventListener('keydown', (e)=>{ if(e.key==='Enter') mainPassBtn.click(); });

/* Auto-focus */
mainPassInput.focus();

/* -------------------- Countdown -------------------- */
function getNextBirthday(){
  const now = new Date();
  const year = now.getFullYear();
  let target = new Date(`${year}-05-25T00:00:00`);
  if(target < now) target = new Date(`${year+1}-05-25T00:00:00`);
  return target;
}

function updateCountdown(){
  const now = new Date();
  const diff = getNextBirthday() - now;
  const d = Math.floor(diff / (1000*60*60*24));
  const h = Math.floor((diff / (1000*60*60)) % 24);
  const m = Math.floor((diff / (1000*60)) % 60);
  const s = Math.floor((diff / 1000) % 60);
  $('#days').textContent = String(d).padStart(2,'0');
  $('#hours').textContent = String(h).padStart(2,'0');
  $('#minutes').textContent = String(m).padStart(2,'0');
  $('#seconds').textContent = String(s).padStart(2,'0');
}
setInterval(updateCountdown, 1000);
updateCountdown();

/* -------------------- Birthday Card -------------------- */
const card = $('#birthday-card');
const closeCard = $('#close-card');
card.addEventListener('click', ()=>{ card.classList.add('open'); });
closeCard.addEventListener('click', (e)=>{ e.stopPropagation(); card.classList.remove('open'); });
card.addEventListener('keydown', (e)=>{ if(e.key==='Enter') card.click(); });

/* -------------------- Gallery loaders -------------------- */
const publicGallery = $('#public-gallery');
const privateGallery = $('#private-gallery');

// Create gallery items. Images are expected at /images/public/photo1.jpg etc.
function createGallery(container, path, count){
  container.innerHTML = '';
  for(let i=1;i<=count;i++){
    const item = document.createElement('div'); item.className = 'item';
    const img = document.createElement('img');
    const filename = `photo${i}.jpg`;
    img.src = `${path}/${filename}`;
    img.alt = filename;
    img.loading = 'lazy';
    // if image missing, replace with data-uri placeholder
    img.onerror = ()=>{ img.src = placeholderDataURI('Add your photo'); }
    item.appendChild(img);
    const cap = document.createElement('div'); cap.className='caption'; cap.textContent = `Photo ${i}`; item.appendChild(cap);
    // click -> open lightbox
    item.addEventListener('click', ()=>openLightbox(img.src, cap.textContent));
    container.appendChild(item);
  }
}
// Load public gallery
createGallery(publicGallery, 'images/public', PUBLIC_COUNT);
// populate private with placeholders (blurred until unlocked)
createGallery(privateGallery, 'images/private', PRIVATE_COUNT);

/* -------------------- Private unlock flow (modal prompt) -------------------- */
const unlockBtn = $('#unlock-private');
const privateOverlay = $('#private-overlay');
unlockBtn.addEventListener('click', ()=>{
  // simple prompt-based modal for password entry
  const v = prompt('Enter password to open Private Memories:');
  if(v === null) return; // cancelled
  if(String(v).trim() === PRIVATE_PASSWORD){
    // reveal private gallery with animation
    privateGallery.classList.remove('blur');
    privateOverlay.style.transition = 'opacity .8s ease';
    privateOverlay.style.opacity = 0; setTimeout(()=>privateOverlay.remove(), 900);
  } else {
    // small shake animation on overlay when wrong
    privateOverlay.animate([{transform:'translateY(0)'},{transform:'translateY(-8px)'},{transform:'translateY(0)'}],{duration:380});
    alert('Incorrect private password');
  }
});

/* -------------------- Lightbox -------------------- */
const lightbox = $('#lightbox');
const lbImg = $('#lightbox-img');
const lbCaption = $('#lightbox-caption');
const lbClose = $('#lightbox-close');

function openLightbox(src, caption){
  lbImg.src = src;
  lbCaption.textContent = caption || '';
  lightbox.classList.remove('hidden');
}
function closeLightbox(){ lightbox.classList.add('hidden'); lbImg.src=''; lbCaption.textContent=''; }
lbClose.addEventListener('click', closeLightbox);
lightbox.addEventListener('click', (e)=>{ if(e.target===lightbox) closeLightbox(); });
document.addEventListener('keydown', (e)=>{ if(e.key==='Escape') closeLightbox(); });

/* -------------------- Music toggle (optional) -------------------- */
const musicToggle = $('#music-toggle');
const bgMusic = $('#bg-music');
musicToggle.addEventListener('click', ()=>{
  if(bgMusic.paused){
    // attempt to play (user gesture required on some browsers)
    bgMusic.play().catch(()=>alert('Add a music file at /images/public/music.mp3 to enable audio'));
    musicToggle.textContent = 'Pause Music';
  } else { bgMusic.pause(); musicToggle.textContent = 'Play Music'; }
});

/* -------------------- Smooth scrolling and nav behavior -------------------- */
document.querySelectorAll('a[href^="#"]').forEach(a=>{
  a.addEventListener('click', (e)=>{
    const href = a.getAttribute('href');
    if(href === '#') return;
    const el = document.querySelector(href);
    if(el){ e.preventDefault(); el.scrollIntoView({behavior:'smooth',block:'center'}); }
  });
});

/* -------------------- Small accessibility tweaks -------------------- */
// ensure keyboard focuses on main input when gate is present
if(document.body.contains(mainPassInput)) mainPassInput.setAttribute('autofocus','');

/* -------------------- End -------------------- */

/*
  Notes for images:
  - Place your photos in the workspace folders:
    - images/public/photo1.jpg ... photo10.jpg
    - images/private/photo1.jpg ... photo6.jpg
  - If you want background music, place an MP3 at: images/public/music.mp3
*/
