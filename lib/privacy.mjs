const PRIVATE = [
  /(?<![\w.])\/(?:Users|home)\/[\w.-]+/g,
  /[A-Za-z]:\\+Users\\+[\w.-]+/g,
  /[\w.+-]+@(?:[\w-]+\.)+[A-Za-z]{2,}(?![\w-])/g,
];

export const privateDetails = (text) => PRIVATE.flatMap((pattern) => text.match(pattern) ?? []);
