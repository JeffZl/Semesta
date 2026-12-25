import { describe, expect, it } from "vitest";

import { evaluationState, MIN_EVALUATION_RESPONSES, overallAverage } from "./evaluation";

describe("evaluationState", () => {
  it("waits for the grades, however many people answered", () => {
    expect(evaluationState({ isPublished: false, responses: 30 })).toBe("waiting_for_grades");
  });

  it("stays hidden until five people answered", () => {
    expect(MIN_EVALUATION_RESPONSES).toBe(5);
    expect(evaluationState({ isPublished: true, responses: 0 })).toBe("too_few");
    expect(evaluationState({ isPublished: true, responses: 4 })).toBe("too_few");
    expect(evaluationState({ isPublished: true, responses: 5 })).toBe("shown");
  });
});

describe("overallAverage", () => {
  it("averages the questions to one decimal", () => {
    expect(overallAverage({ preparation: 4.2, clarity: 3.1, punctuality: 4.8, fairness: 4, support: 3.9 })).toBe(4);
    expect(overallAverage({ preparation: 5, clarity: 5, punctuality: 5, fairness: 5, support: 4 })).toBe(4.8);
  });

  it("is empty when the results are hidden", () => {
    expect(overallAverage(null)).toBeNull();
  });
});
