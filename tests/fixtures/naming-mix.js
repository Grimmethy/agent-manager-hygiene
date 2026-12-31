'use strict';

// Fixture: mixed camelCase and snake_case locals and functions only.

function load_config(path_name) {
  return path_name;
}

function parseValue(raw) {
  return raw;
}

const user_id = 1;
const userName = 'ada';
let retry_count = 0;
let maxSize = 10;

module.exports = { load_config, parseValue, user_id, userName, retry_count, maxSize };
