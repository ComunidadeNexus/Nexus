import { genericPostOgHtml, isPostId, postOgHtml } from "./postOg";

function assert(condition: unknown, message: string) {
  if (!condition) throw new Error(message);
}

assert(isPostId("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1"), "uuid post ids are accepted");
assert(!isPostId("comunidade"), "non uuid paths are ignored");
assert(
  genericPostOgHtml("https://nexus.example/post/x").includes("Nexus | A Maior Comunidade Tech"),
  "private or missing posts use the generic preview",
);
assert(
  postOgHtml({
    title: "Como começar",
    description: "Um post público",
    url: "https://nexus.example/post/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1",
  }).includes("Como começar"),
  "public post preview includes the title",
);
assert(
  !postOgHtml({
    title: "<script>alert(1)</script>",
    description: "x",
    url: "https://nexus.example/post/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1",
  }).includes("<script>alert(1)</script>"),
  "preview html is escaped",
);

console.log("post og tests passed");
