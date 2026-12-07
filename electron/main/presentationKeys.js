// Sends keys pressed on a full-screen output or stage window to the operator window, so the show keeps responding.
function forwardPresentationKey(getOperatorWindow, input) {
  const operatorWindow = getOperatorWindow();
  if (!operatorWindow || operatorWindow.isDestroyed()) return;
  operatorWindow.webContents.send("presentation:key", {
    key: input.key, code: input.code, shiftKey: input.shift, ctrlKey: input.control, metaKey: input.meta, altKey: input.alt,
  });
}

module.exports = { forwardPresentationKey };
