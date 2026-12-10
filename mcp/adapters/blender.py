"""The Blender surface: the website surface, with the folder of the .blend file as the project.

The Blender add-on (templates/blender/) writes <folder>/.kit/notes.json in the Site Review form, with one part of
kind "object" for each selected object. Questions use <folder>/ask/ and DONE is the row in <folder>/changes.md,
so collect, ask, answers, mark_done, and whats_new all work as in website.py. Nothing needs a change here.
"""
from .website import Website


class Blender(Website):
    name = "blender"


ADAPTER = Blender
