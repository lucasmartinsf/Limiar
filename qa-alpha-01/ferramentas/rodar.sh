#!/bin/bash
# rodar.sh <nome> <w> <h> <toque> <porta>
d=/tmp/qa36/dados/$1; rm -rf $d; mkdir -p $d
node /tmp/qa36/ferramentas/servir.js $d/srv $5 > /tmp/qa36/dados/$1.srv.log 2>&1 &
pid=$!; sleep 1
node /tmp/qa36/ferramentas/qa.js http://127.0.0.1:$5/ /tmp/qa36/saida/$1 $2 $3 $4
kill $pid
grep -v "ExperimentalWarning\|trace-warnings" /tmp/qa36/dados/$1.srv.log
