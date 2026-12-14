"""Write complete new files. Also embedded verbatim in standalone editors."""


def save(path, data):
    """Flush to a private sibling and publish without replacing any destination."""
    import errno
    import json
    import os
    from pathlib import Path
    import sys
    from tempfile import NamedTemporaryFile

    destination = Path(path)
    stage = None
    published = False
    try:
        with NamedTemporaryFile(dir=destination.parent, prefix=".reclay-", delete=False) as target:
            stage = Path(target.name)
            if target.write(data) != len(data):
                raise OSError("Incomplete output write")
            target.flush()
            os.fsync(target.fileno())
        try:
            os.link(stage, destination)
        except OSError as error:
            if error.errno in (errno.EXDEV, errno.EPERM, errno.ENOTSUP):
                raise OSError("Choose a writable output directory supporting hard links") from error
            raise
        published = True
    finally:
        if stage is not None:
            try:
                stage.unlink(missing_ok=True)
            except OSError as error:
                print(json.dumps({
                    "warning": "staging-cleanup",
                    "outputPublished": published,
                    "stage": str(stage),
                    "message": str(error),
                }), file=sys.stderr)
