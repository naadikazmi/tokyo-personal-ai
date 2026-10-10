import type { PdfQuizQuestion } from '../types/app';

export function correctOption(question: PdfQuizQuestion): string | null {
  const answer = question.answer.trim();
  const exact = question.options.find(option => option.trim().toLowerCase() === answer.toLowerCase());
  if (exact) return exact;
  const letter = answer.match(/^([A-D])(?:[.)])?$/i);
  return letter ? question.options[letter[1].toUpperCase().charCodeAt(0) - 65] || null : null;
}
export function validQuestions(questions: PdfQuizQuestion[]) {
  const ids = new Set<string>();
  return questions.filter(question => {
    if (!question.id || ids.has(question.id) || !question.question?.trim() || !Array.isArray(question.options) || question.options.length < 2 || question.options.length > 4 || question.options.some(option => typeof option !== 'string' || !option.trim()) || typeof question.answer !== 'string') return false;
    if (new Set(question.options.map(option => option.trim().toLowerCase())).size !== question.options.length || !correctOption(question)) return false;
    ids.add(question.id); return true;
  });
}
export function gradeQuiz(questions: PdfQuizQuestion[], answers: Record<string, string>) {
  const accepted = validQuestions(questions);
  const incorrect = accepted.filter(question => answers[question.id] !== correctOption(question));
  return { total: accepted.length, correct: accepted.length - incorrect.length, weakAreas: incorrect.map(question => question.question) };
}
