// Load this file as a classic script and put <walrusgames-intro></walrusgames-intro>
// at the start of the body. The element removes itself after playback.
(() => {
  class WalrusGamesIntro extends HTMLElement {
    connectedCallback() {
      const shadow = this.attachShadow({ mode: 'open' });
      shadow.innerHTML = `
        <style>
          dialog {
            --duration: 2s;
            position: fixed;
            inset: 0;
            box-sizing: border-box;
            width: 100%;
            height: 100%;
            max-width: none;
            max-height: none;
            margin: 0;
            padding: 0;
            border: 0;
            overflow: hidden;
            background: #000;
            color: #fff;
          }
          dialog[open] {
            display: grid;
            place-items: center;
            animation: exit var(--duration) linear both;
          }
          dialog::backdrop { background: transparent; }
          .wordmark {
            display: flex;
            align-items: baseline;
            white-space: nowrap;
            font: 800 clamp(1.25rem, 12vw, 8rem)/1.15 system-ui, sans-serif;
            letter-spacing: -.055em;
            animation: reveal var(--duration) ease-out both;
          }
          .suffix {
            display: grid;
            grid-template-columns: minmax(0, 0fr);
            animation: expand var(--duration) cubic-bezier(.22, 1, .36, 1) both;
          }
          .suffix > span { overflow: hidden; }
          .games { animation: close-gap var(--duration) ease-out both; }

          @keyframes reveal {
            0% { opacity: 0; filter: blur(.1em); transform: scale(.94); }
            25%, 100% { opacity: 1; filter: blur(0); transform: scale(1); }
          }
          @keyframes expand {
            0%, 30% { grid-template-columns: minmax(0, 0fr); opacity: 0; }
            68%, 100% { grid-template-columns: minmax(0, 1fr); opacity: 1; }
          }
          @keyframes close-gap {
            0%, 30% { margin-inline-start: .07em; }
            68%, 100% { margin-inline-start: 0; }
          }
          @keyframes exit {
            0%, 84% { opacity: 1; }
            100% { opacity: 0; }
          }
          @media (prefers-reduced-motion: reduce) {
            .wordmark, .suffix, .games { animation: none; }
            .suffix { grid-template-columns: minmax(0, 1fr); }
          }
        </style>
        <dialog aria-label="WalrusGames">
          <div class="wordmark" aria-hidden="true">W<span class="suffix"><span>alrus</span></span><span class="games">G</span><span class="suffix"><span>ames</span></span></div>
        </dialog>
      `;

      const dialog = shadow.querySelector('dialog');
      dialog.addEventListener('animationend', (event) => {
        if (event.target === dialog) dialog.close();
      });
      dialog.addEventListener('close', () => {
        this.remove();
        this.dispatchEvent(new Event('finish'));
      }, { once: true });
      dialog.showModal();
    }
  }

  customElements.define('walrusgames-intro', WalrusGamesIntro);
})();
