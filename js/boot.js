// ============ Первый экран, пока грузится приложение ============
// Подключается в index.html раньше app.js и тянет за собой только facts.js и lang.js —
// поэтому факт появляется сразу, пока остальные модули ещё загружаются.
import { loaderHTML } from './facts.js';

const screen = document.getElementById('screen');
if (screen && !screen.innerHTML.trim()) screen.innerHTML = loaderHTML();
