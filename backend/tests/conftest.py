"""Use an in-memory MongoDB for CI tests when explicitly requested."""

import os


if os.getenv("CI_USE_MONGOMOCK", "").lower() == "true":
    import mongomock
    import pymongo

    pymongo.MongoClient = mongomock.MongoClient
