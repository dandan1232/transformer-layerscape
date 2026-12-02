import { useId } from 'react'
import type { Lesson, LessonChapterId, LessonStepId } from '../../domain/lesson/lesson'
import { chapterQuizzes, type LessonQuizAnswers } from './lesson-quiz-state'
import './lesson-quiz.css'

export function LessonReview({
  lesson,
  answers,
  onNavigate,
}: {
  lesson: Lesson
  answers: LessonQuizAnswers
  onNavigate: (stepId: LessonStepId) => void
}) {
  const id = useId()
  const wrongQuizzes = lesson.chapters.flatMap((chapter) => {
    const quiz = chapterQuizzes[chapter.id]
    const answer = answers[chapter.id]
    return quiz && answer !== undefined && answer !== quiz.correctIndex &&
      chapter.steps.some((step) => step.id === quiz.reviewStepId)
      ? [quiz]
      : []
  })
  if (wrongQuizzes.length === 0) return null

  return (
    <section className="lesson-review" aria-labelledby={id}>
      <h2 id={id}>错题回顾</h2>
      <ul role="list">
        {wrongQuizzes.map((quiz) => (
          <li key={quiz.reviewStepId}>
            <span>{quiz.question}</span>
            <button
              className="secondary-action"
              type="button"
              aria-label={`复习：${quiz.question}`}
              onClick={() => onNavigate(quiz.reviewStepId)}
            >
              复习
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function LessonQuiz({
  chapterId,
  selectedIndex,
  onAnswer,
}: {
  chapterId: LessonChapterId
  selectedIndex: number | null
  onAnswer: (index: number) => void
}) {
  const id = useId()
  const quiz = chapterQuizzes[chapterId]
  if (!quiz) return null
  const selectedOption = selectedIndex === null ? null : quiz.options[selectedIndex]
  const isCorrect = selectedIndex === quiz.correctIndex

  return (
    <section className="lesson-quiz" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>章末小练习</h2>
      <p className="lesson-quiz__hint" id={`${id}-hint`}>可以跳过，不影响继续学习；选择后可随时重选。</p>
      <fieldset aria-describedby={`${id}-hint`}>
        <legend>{quiz.question}</legend>
        <div className="lesson-quiz__options">
          {quiz.options.map((option, index) => (
            <label className="lesson-quiz__option" key={option.label} data-selected={selectedIndex === index}>
              <input
                type="radio"
                name={id}
                value={index}
                checked={selectedIndex === index}
                onChange={() => onAnswer(index)}
              />
              <span>{option.label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <p className="lesson-quiz__feedback" role="status" aria-atomic="true">
        {selectedOption && (
          <>
            <strong>{isCorrect ? '答对了。' : '再想一想。'}</strong>
            {selectedOption.explanation}
            {!isCorrect && ' 可在错题回顾中复习。'}
          </>
        )}
      </p>
    </section>
  )
}
