export interface LearnQuiz {
  id: string
  point?: string
  verified?: boolean
  question: string
  options: string[]
  correctIndex: number
  explanation: string
}

export type AnswerMode = '独立作答' | '看过提示' | '猜测'
export interface QuizSubmission {
  mode?: AnswerMode
  quizId: string
  optionIndex: number
}

export function quizOptionLabel(index: number): string {
  return 'ABCDEF'[index] ?? ''
}

export function quizQuestionText(quiz: LearnQuiz): string {
  return [quiz.question, ...quiz.options.map((option, index) => quizOptionLabel(index) + '. ' + option)].join('\n')
}
