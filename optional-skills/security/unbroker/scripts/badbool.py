"""Compatibility boundary for the retired non-commercial broker dataset.

No download, parsing or cache overwrite is performed. Existing user records are
left on disk, but are not an approved source for new actions.
"""
def refresh(*args, **kwargs):
    raise RuntimeError("The restricted broker dataset has been retired from Hebri. "
                       "Existing request histories are preserved; refresh is disabled.")
