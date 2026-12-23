/** Inline, render-blocking script: applies the saved theme before first paint (no flash). */
export const THEME_KEY = 'olivia-theme';

const script = `(function(){try{var t=localStorage.getItem('${THEME_KEY}');if(t==='light'||t==='dark'){document.documentElement.setAttribute('data-theme',t);}}catch(e){}})();`;

export function ThemeScript() {
  return <script dangerouslySetInnerHTML={{ __html: script }} />;
}
