"""The artifact desktop app surface: the website surface, with the app folder as the project.

The app folder holds changes.md, ask/ (templates/tools/ask.py), and .kit/. The app saves its notes to
<app folder>/.kit/notes.json in the same form as Site Review, so collect, ask, answers, mark_done, and whats_new
all work as in website.py.
"""
from .website import Website


class App(Website):
    name = "app"


ADAPTER = App
