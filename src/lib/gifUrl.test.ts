import { isSafeGifUrl } from "./gifUrl";

function assert(condition: unknown, message: string) {
  if (!condition) throw new Error(message);
}

assert(isSafeGifUrl("https://media.giphy.com/media/abc/giphy.gif"), "giphy https is allowed");
assert(isSafeGifUrl("https://media.tenor.com/xyz.gif"), "tenor https is allowed");
assert(!isSafeGifUrl("http://media.giphy.com/media/abc/giphy.gif"), "http is blocked");
assert(!isSafeGifUrl("javascript:alert(1)"), "javascript urls are blocked");
assert(!isSafeGifUrl("https://evil.example/gif.gif"), "unknown hosts are blocked");
assert(!isSafeGifUrl(""), "empty is blocked");

console.log("gifUrl tests passed");
