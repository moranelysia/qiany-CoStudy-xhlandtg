export interface LearnQuiz {
  id: string
  point?: string
  verified?: boolean
  question: string
  options: string[]
  correctIndex: number
  explanation: string
}

export interface QuizSubmission {
  quizId: string
  optionIndex: number
}

export function quizOptionLabel(index: number): string {
  return 'ABCDEF'[index] ?? ''
}

export function quizQuestionText(quiz: LearnQuiz): string {
  return [quiz.question, ...quiz.options.map((option, index) => quizOptionLabel(index) + '. ' + option)].join('\n')
}
