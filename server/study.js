const { fail } = require('./security');
function validateDeck(value) {
  if (!value || !Array.isArray(value.flashcards) || !Array.isArray(value.mcqs)) throw fail('The model did not return a valid study deck. Retry generation.', 502, 'INVALID_MODEL_OUTPUT');
  const text = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 6000;
  const flashcards = value.flashcards.slice(0, 20).map((card, index) => {
    if (!card || !text(card.question) || !text(card.answer)) throw fail('The model returned an invalid flashcard.', 502, 'INVALID_MODEL_OUTPUT');
    return { ...card, id: `card-${index + 1}` };
  });
  const mcqs = value.mcqs.slice(0, 20).map((question, index) => {
    if (!question || !text(question.question) || !text(question.answer) || !Array.isArray(question.options) || question.options.length < 2 || question.options.length > 4 || !question.options.every(text)) throw fail('The model returned an invalid quiz question.', 502, 'INVALID_MODEL_OUTPUT');
    const options = question.options.map(option => option.trim());
    if (new Set(options.map(option => option.toLowerCase())).size !== options.length) throw fail('Quiz options must be distinct.', 502, 'INVALID_MODEL_OUTPUT');
    const answer = options.find(option => option.toLowerCase() === question.answer.trim().toLowerCase());
    if (!answer) throw fail('The quiz answer did not match an option. Retry generation.', 502, 'INVALID_MODEL_OUTPUT');
    return { ...question, id: `question-${index + 1}`, options, answer };
  });
  if (!flashcards.length && !mcqs.length) throw fail('The model returned an empty study deck.', 502, 'INVALID_MODEL_OUTPUT');
  return { flashcards, mcqs };
}
module.exports = { validateDeck };
