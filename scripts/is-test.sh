# What counts as test code, for the check scripts that source this file.
is_test() { # fixtures, harnesses, rigs and the repository contracts are test code too
  [[ "$1" == *.test.ts || "$1" =~ -(harness(-cards)?|rig)\.ts$ || "$1" == *.test.sh || "$1" =~ (^|/)(e2e|testing)/ || "$1" =~ -fixtures?\.ts$ || "$1" =~ ^server/repository-contract[^/]*\.ts$ ]]
}
