import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { STORAGE_KEY, loadTasks, saveTasks } from "../src/storage";
import cases from "../test-data/storage_cases.json";

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

function denyAccess(method) {
  vi.spyOn(Storage.prototype, method).mockImplementation(() => {
    throw new DOMException("denied", "SecurityError");
  });
}

describe("loadTasks", () => {
  it("сообщает, что сохранённого списка нет", () => {
    expect(loadTasks()).toEqual({ status: "empty", tasks: null });
  });

  it.each(cases.valid)("принимает: $title", ({ text, count }) => {
    localStorage.setItem(STORAGE_KEY, text);
    const { status, tasks } = loadTasks();
    expect(status).toBe("ok");
    expect(tasks).toHaveLength(count);
    for (const task of tasks) {
      expect(Object.keys(task)).toEqual(["id", "name", "completed"]);
    }
  });

  it.each(cases.damaged)("отклоняет: $title", ({ text }) => {
    localStorage.setItem(STORAGE_KEY, text);
    expect(loadTasks()).toEqual({ status: "damaged", tasks: [] });
    expect(localStorage.getItem(STORAGE_KEY)).toBe(text);
  });

  it("сообщает о закрытом доступе к хранилищу", () => {
    denyAccess("getItem");
    expect(loadTasks()).toEqual({ status: "unavailable", tasks: null });
  });
});

describe("saveTasks", () => {
  it("записывает только id, название и состояние", () => {
    const task = { id: "todo-1", name: "Купить хлеб", completed: true };
    expect(saveTasks([{ ...task, color: "red" }])).toBe(true);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY))).toEqual([task]);
    expect(loadTasks()).toEqual({ status: "ok", tasks: [task] });
  });

  it("возвращает false, если браузер отказал в записи", () => {
    denyAccess("setItem");
    expect(saveTasks([])).toBe(false);
  });
});
