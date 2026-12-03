// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 The OpenCleave Authors
import { renameSync, existsSync } from 'node:fs';
if (existsSync('preview/index.html')) renameSync('preview/index.html', 'preview/opencleave.html');
