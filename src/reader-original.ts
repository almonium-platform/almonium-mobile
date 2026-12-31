/** Only the native reader chooses the source edition. The page asks once and indexes its aligned text. */
export function paragraphControls(source: string, adapted: string, show: string, restore: string) {
  if (!source) return '';
  return `(function () {
    const labels = ${JSON.stringify({source, adapted, show, restore})};
    const pending = new Set();
    const previous = new WeakMap();
    let originals;
    function label(button, showing) {
      button.dataset.code = showing ? labels.adapted : labels.source;
      button.setAttribute('aria-label', showing ? labels.restore : labels.show);
    }
    function change(block) {
      const button = block.querySelector('.paragraph-level');
      const nodes = previous.get(block);
      const text = originals && originals.get(block.dataset.group);
      if (!button || !block.isConnected) return;
      button.disabled = false;
      if (!nodes && !text) {
        window.ReactNativeWebView.postMessage(JSON.stringify({type:'original-unavailable'}));
        return;
      }
      const before = block.getBoundingClientRect();
      const line = window.innerHeight / 3;
      if (nodes) {
        previous.delete(block);
        block.replaceChildren(...nodes, button);
      } else {
        previous.set(block, Array.from(block.childNodes).filter(n => n !== button));
        block.replaceChildren(document.createTextNode(text), button);
      }
      block.classList.toggle('showing-original', !nodes);
      label(button, !nodes);
      if (before.top < line && before.height > 0) {
        const after = block.getBoundingClientRect();
        const fraction = Math.min(1, (line - before.top) / before.height);
        window.scrollBy(0, after.top - before.top + fraction * (after.height - before.height));
      }
    }
    window.__almoniumOriginal = {
      load: function (html) {
        if (html) {
          originals = new Map();
          const doc = new DOMParser().parseFromString(html, 'text/html');
          doc.querySelectorAll('p[data-group],blockquote[data-group]').forEach(p => originals.set(p.dataset.group, p.textContent));
        }
        pending.forEach(change);
        pending.clear();
      },
      toggle: function (block) {
        if (!block || !block.querySelector('.paragraph-level')) return;
        window.__almoniumParallel?.clear();
        if (originals) { change(block); return; }
        pending.add(block);
        block.querySelector('.paragraph-level').disabled = true;
        if (pending.size === 1) window.ReactNativeWebView.postMessage(JSON.stringify({type:'original-request'}));
      }
    };
    document.querySelectorAll('p[data-group],blockquote[data-group]').forEach(block => {
      const button = document.createElement('button');
      button.className = 'paragraph-level';
      button.type = 'button';
      label(button, false);
      button.onclick = event => {
        event.stopPropagation();
        if (!window.getSelection()?.toString().trim()) window.__almoniumOriginal.toggle(block);
      };
      block.append(button);
    });
  })(); true;`;
}

export function provideOriginal(html: string | null) {
  return `window.__almoniumOriginal?.load(${JSON.stringify(html)}); true;`;
}
