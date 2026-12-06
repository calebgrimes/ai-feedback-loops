"""The artifact desktop app surface: a stub. Every surface operation says supported: false.

TODO: the app keeps its notes in the page's localStorage and asks through <app folder>/ask/ (templates/tools/ask.py),
the same files as the website. When the app writes its notes to a file, read them here, and reuse website.py for
ask, answers, and the changes.md rows. read_state, write_state, and wake work already: the server owns them.
"""
from . import Adapter


class App(Adapter):
    name = "app"


ADAPTER = App
