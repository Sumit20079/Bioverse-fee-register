// A confirm question in the app's own style, instead of the browser's popup.
//   if (!(await askConfirm({ title: 'Delete this test?', body: '...', yes: 'Delete', danger: true }))) return;
// <ConfirmHost /> (mounted once in App) shows it.
let show = null;
export const registerConfirm = (fn) => {
  show = fn;
  return () => { if (show === fn) show = null; };
};
export function askConfirm(opts) {
  if (!show) return Promise.resolve(window.confirm(`${opts.title}${opts.body ? '\n\n' + opts.body : ''}`));
  return new Promise((resolve) => show({ ...opts, resolve }));
}
