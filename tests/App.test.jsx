import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import App from "../src/App";
import { MESSAGES, STORAGE_KEY } from "../src/storage";

const DEMO = [
  { id: "todo-0", name: "Eat", completed: true },
  { id: "todo-1", name: "Sleep", completed: false },
];

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const open = () => render(<App tasks={DEMO} />);
const reopen = () => {
  cleanup();
  open();
};
const stored = () => JSON.parse(localStorage.getItem(STORAGE_KEY));
const names = () => screen.queryAllByRole("checkbox").map((box) => box.labels[0].textContent);
const click = (name) => fireEvent.click(screen.getByRole("button", { name }));
const type = (label, value) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

function add(name) {
  type("What needs to be done?", name);
  click("Add");
}

describe("сохранение после операций", () => {
  it("добавление", () => {
    open();
    add("Купить хлеб");
    expect(stored()).toHaveLength(3);
    expect(stored()[2]).toMatchObject({ name: "Купить хлеб", completed: false });
    expect(stored()[2].id).toMatch(/^todo-.+/);
    reopen();
    expect(names()).toEqual(["Eat", "Sleep", "Купить хлеб"]);
  });

  it("редактирование", () => {
    open();
    click("Edit Sleep");
    type("New name for Sleep", "Спать");
    click(/^Save/);
    expect(stored()[1]).toEqual({ id: "todo-1", name: "Спать", completed: false });
    reopen();
    expect(names()).toEqual(["Eat", "Спать"]);
  });

  it("удаление", () => {
    open();
    click("Delete Eat");
    expect(stored()).toEqual([DEMO[1]]);
    reopen();
    expect(names()).toEqual(["Sleep"]);
  });

  it("завершение и возврат в активные", () => {
    open();
    fireEvent.click(screen.getByLabelText("Sleep"));
    expect(stored()[1].completed).toBe(true);
    reopen();
    expect(screen.getByLabelText("Sleep").checked).toBe(true);
    fireEvent.click(screen.getByLabelText("Sleep"));
    expect(stored()[1].completed).toBe(false);
  });
});

describe("открытие приложения", () => {
  it("первый запуск показывает начальный список и ничего не записывает", () => {
    open();
    expect(names()).toEqual(["Eat", "Sleep"]);
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("удалённый целиком список остаётся пустым", () => {
    open();
    click("Delete Eat");
    click("Delete Sleep");
    reopen();
    expect(names()).toEqual([]);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("повреждённые данные дают сообщение и пустой список, работа продолжается", () => {
    localStorage.setItem(STORAGE_KEY, "[{");
    open();
    expect(screen.getByRole("alert").textContent).toBe(MESSAGES.damaged);
    expect(names()).toEqual([]);
    add("Купить хлеб");
    expect(screen.queryByRole("alert")).toBeNull();
    reopen();
    expect(names()).toEqual(["Купить хлеб"]);
  });

  it("закрытое хранилище не мешает запуску", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("denied", "SecurityError");
    });
    open();
    expect(screen.getByRole("alert").textContent).toBe(MESSAGES.unavailable);
    expect(names()).toEqual(["Eat", "Sleep"]);
  });
});

it("отказ в записи: задача видна, выводится сообщение", () => {
  open();
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new DOMException("full", "QuotaExceededError");
  });
  add("Купить хлеб");
  expect(names()).toContain("Купить хлеб");
  expect(screen.getByRole("alert").textContent).toBe(MESSAGES.notSaved);
});

describe("исходные функции", () => {
  it("фильтры отбирают задачи и не меняют сохранённый список", () => {
    open();
    add("Купить хлеб");
    const before = localStorage.getItem(STORAGE_KEY);
    const filters = within(document.querySelector(".filters"));
    fireEvent.click(filters.getByText("Active"));
    expect(names()).toEqual(["Sleep", "Купить хлеб"]);
    fireEvent.click(filters.getByText("Completed"));
    expect(names()).toEqual(["Eat"]);
    fireEvent.click(filters.getByText("All"));
    expect(names()).toHaveLength(3);
    expect(localStorage.getItem(STORAGE_KEY)).toBe(before);
  });

  it("отмена редактирования не меняет задачу", () => {
    open();
    click("Edit Sleep");
    type("New name for Sleep", "Спать");
    click(/^Cancel/);
    expect(names()).toEqual(["Eat", "Sleep"]);
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });
});
