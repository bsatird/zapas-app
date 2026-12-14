// Right and wrong answers to any exercise, for tests.
import type { Answer, Exercise } from '../exercises';

export function correctAnswer(ex: Exercise): Answer {
  switch (ex.type) {
    case 'chooseTranslation':
    case 'chooseWord':
    case 'listen':
      return { kind: 'choice', wordId: ex.word.id };
    case 'assemble': {
      const used = new Set<number>();
      return {
        kind: 'tiles',
        tileIds: [...ex.word.word].map((ch) => {
          const tile = ex.tiles.find((t) => t.text === ch && !used.has(t.id))!;
          used.add(tile.id);
          return tile.id;
        }),
      };
    }
    case 'spell':
      return { kind: 'text', text: ex.word.word };
  }
}

export function wrongAnswer(ex: Exercise): Answer {
  switch (ex.type) {
    case 'chooseTranslation':
    case 'chooseWord':
    case 'listen':
      return { kind: 'choice', wordId: ex.options.find((o) => o.wordId !== ex.word.id)!.wordId };
    case 'assemble':
      return { kind: 'tiles', tileIds: [] };
    case 'spell':
      return { kind: 'text', text: 'zzzzzzzz' };
  }
}
