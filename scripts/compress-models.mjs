import fs from "node:fs";
import { gzipSync } from "node:zlib";
for (const name of ["catalog","female-atlas"]) {
  const catalog=JSON.parse(fs.readFileSync("public/models/"+name+".json","utf8"));
  let compressedBytes=0;
  for (const chunk of catalog.chunks) {
    const file="public"+chunk.url.replace("/models/","/models/overview/");
    const packed=gzipSync(fs.readFileSync(file),{level:9});
    fs.writeFileSync(file+".gz",packed);
    compressedBytes+=packed.length;
  }
  console.log({name,compressedBytes});
}
