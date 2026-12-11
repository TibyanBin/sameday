#!/bin/bash
# Rebuilds the database and reloads the seed data.

cd "$(dirname "$0")/.."

read -s -p "MySQL password: " MYSQL_PWD
export MYSQL_PWD
echo

for file in schema triggers procedures seed; do
  echo "Loading $file.sql"
  mysql -u root < database/$file.sql
done

echo "Done"
