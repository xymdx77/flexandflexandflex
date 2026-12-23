// В Node.js 25+ есть собственный localStorage, и без ключа --localstorage-file
// он равен undefined. Тестам нужен браузерный вариант из jsdom.
for (const key of ["localStorage", "Storage"]) {
  Object.defineProperty(globalThis, key, {
    configurable: true,
    value: globalThis.jsdom.window[key],
  });
}
