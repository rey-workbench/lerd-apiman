(() => {
  window.UI = window.UI || {};

  function readFileAsBase64(file) {
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(String(fr.result || '').split(',')[1] || '');
      fr.onerror = () => reject(fr.error || new Error('Failed to read file'));
      fr.readAsDataURL(file);
    });
  }

  window.UI.readFileAsBase64 = readFileAsBase64;

  window.UI.FileDropZone = function FileDropZone({ fileName = '', fileSize = 0, compact = false, spot = '', onPick, onClear }) {
    const { el, Icon, Button, Pill, formatBytes } = window.UI;
    let zone;
    const fileInput = el('input', {
      type: 'file',
      class: 'apiman-file-input',
      title: 'Click to choose file or drag & drop here',
      onChange: (e) => handleFile(e.target.files && e.target.files[0])
    });

    async function handleFile(file) {
      if (!file) return;
      try {
        const base64 = await readFileAsBase64(file);
        onPick({ name: file.name, size: file.size, base64 });
      } catch (err) {
        if (window.UI.Spotlight && zone) window.UI.Spotlight.show({ target: zone, title: 'Failed to read file', message: err.message || 'Could not read selected file.' });
      } finally {
        fileInput.value = '';
      }
    }

    zone = el('div', {
      class: `apiman-dropzone${compact ? ' is-compact' : ''}${fileName ? ' has-file' : ''}`,
      'data-spot': spot || undefined,
      onDragOver: (e) => { e.preventDefault(); zone.classList.add('is-dragover'); },
      onDragLeave: () => zone.classList.remove('is-dragover'),
      onDrop: (e) => {
        e.preventDefault();
        e.stopPropagation();
        zone.classList.remove('is-dragover');
        handleFile(e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]);
      }
    },
      fileInput,
      Icon('upload', compact ? 13 : 18),
      fileName
        ? el('span', { class: 'apiman-dropzone-name apiman-truncate apiman-grow lerd-mono' }, fileName)
        : el('span', { class: 'apiman-dropzone-hint apiman-grow' }, compact ? 'Drop file or click to browse' : 'Click to choose file or drag & drop here'),
      fileSize ? Pill({ text: formatBytes(fileSize), mono: true }) : null,
      fileName && onClear ? Button({ icon: 'close', size: 'xs', variant: 'ghost', className: 'apiman-dropzone-clear', title: 'Remove file', onClick: (e) => { e.preventDefault(); e.stopPropagation(); onClear(); } }) : null
    );
    return zone;
  };
})();
