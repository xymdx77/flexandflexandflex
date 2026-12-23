"""Проверка сценариев из приложений Б, В и Г отчёта (вариант 2) в Microsoft Edge.

Запуск из корня репозитория после npm install и npm run build:

    pip install playwright
    python tests/check_protocols.py [папка для снимков]

Скрипт сам запускает сервер vite preview на порту 4179 и останавливает его.
"""
import json
import subprocess
import sys
import time
import urllib.request

from playwright.sync_api import sync_playwright

URL = "http://127.0.0.1:4179/"
KEY = "todomatic.tasks"
DAMAGED = "Сохранённые данные повреждены, поэтому список пуст."
SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
results = []

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")


def check(code, title, ok, fact):
    results.append(bool(ok))
    print(f"{code}  {title}\n    факт: {fact}\n    итог: {'совпало' if ok else 'РАСХОЖДЕНИЕ'}")


class Tab:
    """Вкладка браузера с приложением."""

    def __init__(self, context, script=None):
        self.page = context.new_page()
        if script:
            self.page.add_init_script(script)
        self.page.goto(URL)
        self.page.wait_for_selector(".todoapp")

    def reload(self):
        self.page.reload()
        self.page.wait_for_selector(".todoapp")

    def names(self):
        return [t.strip() for t in self.page.locator(".todo-label").all_inner_texts()]

    def done(self):
        boxes = self.page.locator(".todo input[type=checkbox]")
        return [boxes.nth(i).is_checked() for i in range(boxes.count())]

    def notice(self):
        found = self.page.locator(".notice")
        return found.inner_text() if found.count() else ""

    def raw(self):
        return self.page.evaluate(f"localStorage.getItem('{KEY}')")

    def stored(self):
        text = self.raw()
        return None if text is None else json.loads(text)

    def put(self, text):
        self.page.evaluate("([k, v]) => localStorage.setItem(k, v)", [KEY, text])
        self.reload()

    def add(self, name):
        self.page.fill("#new-todo-input", name)
        self.page.click("form button[type=submit]")

    def todo(self, index):
        return self.page.locator(".todo").nth(index)

    def edit(self, index, name, button=".todo-edit"):
        self.todo(index).get_by_text("Edit").click()
        self.page.fill(".todo-text", name)
        self.page.click(button)

    def remove(self, index):
        self.todo(index).locator(".btn__danger").click()

    def filter(self, name):
        self.page.click(f".filters >> text={name}")

    def shot(self, name):
        if SHOTS:
            self.page.locator(".todoapp").screenshot(path=f"{SHOTS}/{name}.png")


def operations(context):
    print("ПРИЛОЖЕНИЕ Б. Сохранение списка")
    t = Tab(context)
    check("Б1", "первое открытие", t.names() == ["Eat", "Sleep", "Repeat"] and t.raw() is None
          and not t.notice(), f"{t.names()}, запись: {t.raw()}")
    t.shot("first")
    t.add("Купить хлеб")
    s = t.stored()
    check("Б2", "добавление", len(s) == 4 and list(s[3]) == ["id", "name", "completed"],
          f"записей {len(s)}, последняя {s[3]}")
    new_id = s[3]["id"]
    t.reload()
    check("Б3", "перезагрузка", t.names()[3:] == ["Купить хлеб"], t.names())
    t.edit(3, "Купить молоко")
    s = t.stored()
    check("Б4", "редактирование", s[3]["name"] == "Купить молоко" and s[3]["id"] == new_id,
          f"{s[3]['name']}, id прежний: {s[3]['id'] == new_id}")
    t.todo(3).locator("input[type=checkbox]").check()
    check("Б5", "завершение", t.stored()[3]["completed"] is True, t.stored()[3]["completed"])
    t.remove(0)
    check("Б6", "удаление", len(t.stored()) == 3, [x["name"] for x in t.stored()])
    t.shot("saved")
    t.page.close()
    t = Tab(context)
    check("Б7", "новая вкладка", t.names() == ["Sleep", "Repeat", "Купить молоко"]
          and t.done() == [False, False, True], f"{t.names()}, {t.done()}")
    for _ in range(3):
        t.remove(0)
    t.reload()
    check("Б8", "удалены все задачи", t.names() == [] and t.raw() == "[]" and not t.notice(),
          f"{t.names()}, запись {t.raw()}, сообщение: {t.notice() or 'нет'}")


def failures(browser, context):
    print("\nПРИЛОЖЕНИЕ В. Ошибки хранилища")
    t = Tab(context)
    task = {"id": "todo-1", "name": "Купить хлеб", "completed": False}
    for code, title, text in [
        ("В1", "оборванный JSON", '[{"id":"todo-1","name":"Куп'),
        ("В2", "объект вместо списка", json.dumps(task)),
        ("В3", "задача без id", '[{"name":"Купить хлеб","completed":false}]'),
        ("В4", "два одинаковых id", json.dumps([task, task])),
    ]:
        t.put(text)
        check(code, title, t.notice().startswith(DAMAGED) and t.names() == []
              and t.raw() == text, f"{t.notice()} {t.names()}, запись прежняя: {t.raw() == text}")
    t.shot("damaged")
    t.add("Купить хлеб")
    gone = t.notice() == ""
    t.reload()
    check("В5", "добавление после ошибки", gone and t.names() == ["Купить хлеб"] and not t.notice(),
          f"сообщение исчезло: {gone}, {t.names()}")
    size = t.page.evaluate(
        """() => { let part = 'x'.repeat(1 << 20), n = 0;
        while (part.length) { try { localStorage.setItem('fill' + n, part); n++; }
        catch { part = part.slice(0, part.length >> 1); } }
        return Object.keys(localStorage)
            .reduce((s, k) => s + k.length + localStorage[k].length, 0); }"""
    )
    t.add("Большая задача")
    check("В6", "хранилище заполнено", t.notice().startswith("Не удалось сохранить")
          and t.names() == ["Купить хлеб", "Большая задача"] and len(t.stored()) == 1,
          f"{t.notice()} На странице {t.names()}, сохранено {len(t.stored())}; занято {size}")
    t.shot("full")
    denied = browser.new_context(viewport={"width": 640, "height": 900})
    d = Tab(denied, "Object.defineProperty(window, 'localStorage', {get() {"
                    " throw new DOMException('denied', 'SecurityError'); }})")
    check("В7", "доступ к хранилищу закрыт", d.notice().startswith("Хранилище браузера недоступно")
          and len(d.names()) == 3, f"{d.notice()} {d.names()}")
    two = browser.new_context(viewport={"width": 640, "height": 900})
    a, b = Tab(two), Tab(two)
    a.add("Из первой")
    b.add("Из второй")
    a.reload()
    check("В8", "две вкладки", a.names()[3:] == ["Из второй"], a.names())


def original(browser):
    print("\nПРИЛОЖЕНИЕ Г. Исходные функции")
    t = Tab(browser.new_context(viewport={"width": 640, "height": 900}))
    t.filter("Active")
    active = t.names()
    t.filter("Completed")
    check("Г1", "фильтры", active == ["Sleep", "Repeat"] and t.names() == ["Eat"],
          f"Active {active}, Completed {t.names()}")
    t.filter("All")
    t.edit(1, "Другое", ".todo-cancel")
    check("Г2", "отмена редактирования", t.names()[1] == "Sleep", t.names())
    t.remove(0)
    heading = t.page.evaluate("document.activeElement.id")
    check("Г3", "фокус после удаления", heading == "list-heading", heading)
    t.filter("Active")
    t.todo(0).locator("input[type=checkbox]").click()
    check("Г4", "завершение при фильтре Active", t.names() == ["Repeat"]
          and t.page.inner_text("#list-heading") == "1 task remaining",
          f"{t.names()}, {t.page.inner_text('#list-heading')}")
    t.filter("All")
    t.add("")
    t.reload()
    check("Г5", "пустое название", t.names() == ["Sleep", "Repeat", ""] and not t.notice(),
          f"{t.names()}, сообщение: {t.notice() or 'нет'}")


def main():
    server = subprocess.Popen(
        ["node", "node_modules/vite/bin/vite.js", "preview", "--host", "127.0.0.1",
         "--port", "4179", "--strictPort"],
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(50):
            try:
                urllib.request.urlopen(URL, timeout=1)
                break
            except OSError:
                time.sleep(0.2)
        with sync_playwright() as pw:
            browser = pw.chromium.launch(channel="msedge")
            context = browser.new_context(viewport={"width": 640, "height": 900})
            errors, hosts = [], set()
            context.on("weberror", lambda e: errors.append(str(e.error)))
            context.on("request", lambda r: hosts.add(r.url.split("/")[2]))
            operations(context)
            failures(browser, context)
            original(browser)
            print(f"\nMicrosoft Edge {browser.version}, ошибок страниц: {len(errors)}, "
                  f"запросы к: {', '.join(hosts)}")
            browser.close()
    finally:
        server.terminate()
    print(f"Совпало {sum(results)} из {len(results)}")
    return 0 if all(results) else 1


if __name__ == "__main__":
    sys.exit(main())
