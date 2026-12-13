import {findRecipes} from '../app/shared/recipes.ts';
const args = process.argv.slice(2);
const all = args[0] === '--all';
const results = findRecipes((all ? args.slice(1) : args).join(' '));
console.log(JSON.stringify(all ? results : results.slice(0, 5), null, 2));
