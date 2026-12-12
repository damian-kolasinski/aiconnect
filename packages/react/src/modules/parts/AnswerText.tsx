// The answer as it streams: its light Markdown drawn as paragraphs, headings, lists, code blocks, dividers,
// tables and quotations, with the cyan caret at the end of the text while more is coming. Only the links the
// conversation's guards allow are drawn, and those to other sites open in a new tab. A safe answer that
// replaced what a guard stopped is marked, for the site's styles. Each piece of the stream reads the answer
// again only from its last blocks (answerReading.ts), and a block that did not change is not drawn again.

import { memo, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { AnswerBlock } from './answerMarkdown.ts';
import { createAnswerReader } from './answerReading.ts';
import { AnswerCode } from './AnswerCode.tsx';
import { Runs } from './AnswerRuns.tsx';
import { AnswerTable } from './AnswerTable.tsx';

// The reader can settle each step with a sublist separately. Wrap consecutive steps of the same
// kind in one list so the browser counts them together and announces one list to a screen reader.
function renderBlocks(blocks: AnswerBlock[], caret: ReactNode): ReactNode[] {
  const render = (index: number) => (
    <Block key={index} block={blocks[index]} caret={index === blocks.length - 1 ? caret : null} />
  );
  const result: ReactNode[] = [];
  for (let at = 0; at < blocks.length; at += 1) {
    const block = blocks[at];
    if (block.kind !== 'list') {
      result.push(render(at));
      continue;
    }
    const start = at;
    const items = [render(at)];
    let dir = block.dir;
    let next = blocks[at + 1];
    while (next?.kind === 'list' && next.ordered === block.ordered) {
      dir ??= next.dir;
      at += 1;
      items.push(render(at));
      next = blocks[at + 1];
    }
    result.push(block.ordered
      ? <ol key={start} dir={dir} start={block.start}>{items}</ol>
      : <ul key={start} dir={dir}>{items}</ul>);
  }
  return result;
}

// A block keeps its object while it does not change and has no caret, so memo skips it.
const Block = memo(function Block({ block, caret }: { block: AnswerBlock; caret: ReactNode }) {
  if (block.kind === 'code') {
    return <AnswerCode language={block.language} text={block.text} caret={caret} />;
  }
  if (block.kind === 'rule') {
    return <><hr />{caret}</>;
  }
  if (block.kind === 'table') {
    const { align, header, rows, lastRowCells, dir } = block;
    return (
      <AnswerTable align={align} header={header} rows={rows} lastRowCells={lastRowCells} dir={dir} caret={caret} />
    );
  }
  if (block.kind === 'quote') {
    return <blockquote dir={block.dir}>{renderBlocks(block.blocks, caret)}</blockquote>;
  }
  if (block.kind === 'list') {
    // The list names one direction (listDirection in textDirection.ts), so its numbers or bullets stay in one
    // column. An item's words sit in a bdi, which reads their own direction, so a Latin name in a Hebrew list
    // keeps its punctuation at its end without moving that column.
    return block.items.map((runs, index) => {
      const last = index === block.items.length - 1;
      return (
        <li key={index}>
          <bdi><Runs runs={runs} caret={last && !block.children ? caret : null} /></bdi>
          {last && block.children && renderBlocks(block.children, caret)}
        </li>
      );
    });
  }
  const className = block.kind === 'heading' ? 'aic-answer-heading' : undefined;
  return <p className={className}><Runs runs={block.runs} caret={caret} /></p>;
});

export interface AnswerTextProps {
  text: string;
  streaming: boolean;
  linkAllowed: (href: string) => boolean;
  blocked?: boolean;
}

export function AnswerText({ text, streaming, linkAllowed, blocked }: AnswerTextProps) {
  // The reader keeps the blocks of the text it read last as a cache. The blocks it gives depend on the text alone,
  // so a new answer in the same module, as in the search bar, never shows a block of the one before.
  const [read] = useState(createAnswerReader);
  const blocks = useMemo(() => read(text, streaming, linkAllowed), [read, text, streaming, linkAllowed]);
  if (blocks.length === 0) {
    return null;
  }
  const caret = streaming ? <span className="aic-caret" aria-hidden="true" /> : null;
  return (
    <div className="aic-answer" data-blocked={blocked || undefined}>
      {renderBlocks(blocks, caret)}
    </div>
  );
}
