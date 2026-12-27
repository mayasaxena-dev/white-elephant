import { seal } from './mail.js';
import { DEFS, box, shrink, confetti } from './art.js';

const $ = id => document.getElementById(id);
document.body.insertAdjacentHTML('afterbegin', DEFS);
let img = null, file = null;

async function choose(f) {
  if (!f) return;
  img = null;
  $('msg').textContent = 'Loading the picture…';
  try {
    img = await shrink(f);
    $('preview').src = img;
    $('preview').hidden = false;
    $('msg').textContent = '';
  } catch {
    $('preview').hidden = true;
    $('msg').textContent = 'This browser can’t read that picture. Try a JPEG or PNG, or a screenshot of it.';
  }
}
$('file').onchange = e => choose(e.target.files[0]);
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => { e.preventDefault(); choose(e.dataTransfer.files[0]); });

$('form').onsubmit = e => {
  e.preventDefault();
  const from = $('from').value.trim();
  if (!from) return void ($('msg').textContent = 'Add your name first.');
  if (!img) return void ($('msg').textContent = 'Choose a picture first.');
  const slug = from.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'guest';
  file = new File([seal({ from, title: $('title').value.trim(), img })], `gift-from-${slug}.txt`, { type: 'text/plain' });
  $('form').hidden = true;
  $('done').hidden = false;
  $('boxed').innerHTML = box(from.length);
  $('share').hidden = !navigator.canShare?.({ files: [file] });
  confetti($('boxed'));
};
$('share').onclick = () => navigator.share({ files: [file] }).catch(() => {});
$('save').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};
$('again').onclick = () => {
  img = null;
  $('title').value = $('file').value = '';
  $('preview').hidden = true;
  $('preview').removeAttribute('src');
  $('done').hidden = true;
  $('form').hidden = false;
};
