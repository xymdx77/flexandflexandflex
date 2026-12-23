// Модуль сохранения списка задач в localStorage.

export const STORAGE_KEY = "todomatic.tasks";

export const MESSAGES = {
  damaged:
    "Сохранённые данные повреждены, поэтому список пуст. Новые задачи сохранятся как обычно.",
  unavailable:
    "Хранилище браузера недоступно. Задачи пропадут после закрытия страницы.",
  notSaved: "Не удалось сохранить список. Последнее изменение не записано.",
};

function isTask(value) {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof value.id === "string" &&
    value.id !== "" &&
    typeof value.name === "string" &&
    typeof value.completed === "boolean"
  );
}

function isTaskList(value) {
  return (
    Array.isArray(value) &&
    value.every(isTask) &&
    new Set(value.map((task) => task.id)).size === value.length
  );
}

function pickFields({ id, name, completed }) {
  return { id, name, completed };
}

// Возвращает { status, tasks }. Статусы: "ok", "empty" (ничего не сохранено),
// "damaged" (данные повреждены), "unavailable" (нет доступа к хранилищу).
// При "empty" и "unavailable" tasks равно null: начальный список выбирает App.
export function loadTasks() {
  let text;
  try {
    text = localStorage.getItem(STORAGE_KEY);
  } catch {
    return { status: "unavailable", tasks: null };
  }
  if (text === null) {
    return { status: "empty", tasks: null };
  }
  try {
    const data = JSON.parse(text);
    if (isTaskList(data)) {
      return { status: "ok", tasks: data.map(pickFields) };
    }
  } catch {
    // Строка не является JSON: ответ тот же, что и для неверной структуры.
  }
  return { status: "damaged", tasks: [] };
}

// Возвращает true, если список записан, и false, если браузер отказал.
export function saveTasks(tasks) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks.map(pickFields)));
    return true;
  } catch {
    return false;
  }
}
