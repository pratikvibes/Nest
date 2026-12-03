/* Download a whole event, circle or selection as a zip. The server builds it as it streams, so the browser just saves a normal download. */
import { notify } from './toast';
import { isLocalMode } from './mode';
import { localZip } from './local/zip';

/* items: [{ id, folder }] — `folder` puts the file in a sub-folder of the zip. */
export function downloadZip(name, items) {
  if (!items.length) return;
  if (isLocalMode()) { // no server: the zip is built here, in the browser
    notify({ key: 'zip', type: 'info', title: 'Preparing your zip', text: `${items.length} ${items.length === 1 ? 'file' : 'files'} from “${name}”. The download starts when it is ready.`, duration: 7000 });
    localZip(name, items).catch((e) => notify({ key: 'zip', type: 'error', title: 'Couldn’t make the zip', text: e.message || 'Try again.' }));
    return;
  }
  let frame = document.getElementById('nest-zip-frame');
  if (!frame) {
    frame = document.createElement('iframe');
    frame.id = 'nest-zip-frame';
    frame.name = 'nest-zip-frame';
    frame.title = 'Zip download';
    frame.hidden = true;
    document.body.appendChild(frame);
  }
  const form = document.createElement('form');
  form.method = 'POST';
  form.action = '/api/zip';
  form.target = 'nest-zip-frame';
  form.style.display = 'none';
  const input = document.createElement('input');
  input.type = 'hidden';
  input.name = 'payload';
  input.value = JSON.stringify({ name, items });
  form.appendChild(input);
  document.body.appendChild(form);
  form.submit();
  form.remove();
  notify({ key: 'zip', type: 'info', title: 'Preparing your zip', text: `${items.length} ${items.length === 1 ? 'file' : 'files'} from “${name}”. The download starts in a moment and large ones can take a while.`, duration: 7000 });
}
