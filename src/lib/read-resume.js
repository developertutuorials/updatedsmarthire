import * as pdfjs from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export async function readResume(file) {
  if (file.size > 5 * 1024 * 1024) throw new Error("Choose a file up to 5 MB.");
  if (/\.txt$/i.test(file.name)) return (await file.text()).trim();
  if (!/\.pdf$/i.test(file.name)) throw new Error("Choose a PDF or TXT resume.");

  const document = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  try {
    const pages = [];
    for (let number = 1; number <= document.numPages; number++) {
      const page = await document.getPage(number);
      const content = await page.getTextContent();
      pages.push(content.items.map(item => item.str).join(" "));
    }
    return pages.join("\n").trim();
  } finally {
    await document.destroy();
  }
}
