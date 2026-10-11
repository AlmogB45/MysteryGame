/**
 * Content validator: Zod schemas, id cross-references, template tokens, and a full render pass of every
 * authored string with extreme family configurations. Exit code 1 on any problem.
 *   npm run validate
 */
import { buildContent, ContentError } from '../src/content/loader';
import { renderAllContentStrings, extremeFamilies } from '../src/content/coverage';
import { nodeContentFiles } from './node-content';

const files = nodeContentFiles();
try {
  const content = buildContent(files);
  let rendered = 0;
  const problems: string[] = [];
  for (const fam of extremeFamilies(content)) {
    const res = renderAllContentStrings(content, fam);
    rendered += res.count;
    problems.push(...res.problems);
  }
  if (problems.length) throw new ContentError(problems);
  console.log(
    `Content OK — ${Object.keys(files).length} files, ${content.districts.length} districts, ${rendered} template renders checked.`,
  );
} catch (e) {
  if (e instanceof ContentError) {
    console.error(e.message);
    process.exit(1);
  }
  throw e;
}
