## nnx feature move

Move a feature before or after another feature in the same project

### Synopsis

Move a feature before or after another feature in the same project.

The order is shared with the WebUI sidebar and decides the order of nnx feature.
Archived features and features in archived projects cannot be moved.

```
nnx feature move FEATURE_ID (--before FEATURE_ID | --after FEATURE_ID) [flags]
```

### Examples

```
nnx feature move F-3 --before F-1
nnx feature move F-3 --after F-2
```

### Options

```
      --after string    feature ID to place the feature after
      --before string   feature ID to place the feature before
  -h, --help            help for move
```

### Options inherited from parent commands

```
      --config string           YAML configuration path (env: NNX_CONFIG)
      --db string               SQLite database path (env: NNX_DB)
      --github-fixture string   GitHub fixture JSON path, or demo
      --json                    output JSON
```

### SEE ALSO

* [nnx feature](nnx_feature.md)	 - List features or show one by ID

